// Reads data/raw/<set>/, grades every run, writes data/results/summary.json,
// site/data/results.json, site/data/transcripts.json and the generated block in README.md.
// No model calls.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS, scenarioById, targetStates } from '../site/core/scenarios.mjs';
import { gradeRun, gradeSingle } from '../site/core/grade.mjs';
import { passAt1, passHatK, wilson } from '../site/core/stats.mjs';
import { CONDITIONS } from '../site/core/prompts.mjs';
import { STATE_CONDITIONS, normQuote } from '../site/core/provenance.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const set = process.argv.includes('--set') ? process.argv[process.argv.indexOf('--set') + 1] : 'main';
const RAW = join(ROOT, 'data', 'raw', set);
const PARAMS = JSON.parse(readFileSync(join(ROOT, 'prompts', 'v1', 'params.json'), 'utf8'));
const FREEZE = JSON.parse(readFileSync(join(ROOT, 'prompts', 'v1', 'freeze.json'), 'utf8'));
const CONDS = PARAMS.conditions_by_set?.[set] ?? [...PARAMS.conditions, 'single'];
const MULTI = CONDS.filter((c) => c !== 'single');
const LABELS = [...CONDITIONS, ...STATE_CONDITIONS];
const KS = [1, 4, 8];
// Extra sets (added after the main run): aborted runs and runs with an invalid output are neither
// passed nor failed. They leave the denominator and are counted on their own. Main keeps its rule.
// D/E (set `provenance`, prereg-v3): unusable runs count as failed, as in main; the variant
// without them is reported next to it (`pass_usable`).
const EXTRA = set !== 'main';
const EXCLUDE = EXTRA && set !== 'provenance';
const MODELS = PARAMS.sets?.[set] ?? PARAMS.models;
const invalidIn = (t) => (t.errors?.length ? 1 : 0) + (t.attempts ?? []).filter((a) => a.errors?.length).length;
const unusable = (e) => e.run.aborted || e.run.turns.some((t) => invalidIn(t) > 0);
// Gateway models: the list price that `claude -p` reports is not theirs, so cost = tokens x price.
const priced = (e) => {
  const p = MODELS.find((m) => m.key === e.run.model_key)?.usd_per_mtok;
  if (!p) return e.run.cost_usd ?? 0;
  return e.run.turns.reduce((s, t) => s + ((t.usage?.input_tokens ?? 0) + (t.usage?.cache_read_input_tokens ?? 0) + (t.usage?.cache_creation_input_tokens ?? 0)) * p.input / 1e6 + (t.usage?.output_tokens ?? 0) * p.output / 1e6, 0);
};

export function loadRuns(raw = RAW) {
  if (!existsSync(raw)) return [];
  return readdirSync(raw, { recursive: true }).map(String).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(raw, f), 'utf8')));
}

// EXPLORATION, added after seeing the first runs (not pre-registered): the strict draft check
// counts calendar facts ("Mo–Mi Offsite") written into excluded_days as errors. This lenient
// variant only asks whether the wishes are in the draft: every excluded day is listed, no
// retracted or required day is excluded, and people, duration, time limits and title match.
export function draftLenientFailures(states, i, draft) {
  if (!draft) return ['kein gültiger Entwurf'];
  const state = states[i];
  const retracted = new Set(states.slice(0, i).flatMap((s) => s.notDays).filter((d) => !state.notDays.includes(d)));
  const out = [];
  const same = (a, b) => [...new Set(a)].sort().join('|') === [...new Set(b)].sort().join('|');
  if (state.participants && !same(draft.participants, state.participants)) out.push('Teilnehmende');
  if (state.duration_min && draft.duration_min !== state.duration_min) out.push('Dauer');
  for (const d of state.notDays) if (!draft.excluded_days.includes(d)) out.push(`${d} nicht ausgeschlossen`);
  for (const d of draft.excluded_days) if (retracted.has(d) || d === state.day) out.push(`${d} ausgeschlossen, gilt nicht mehr`);
  if (state.earliestStart && (draft.earliest_start == null || draft.earliest_start < state.earliestStart)) out.push('früheste Startzeit');
  if (state.latestEnd && (draft.latest_end == null || draft.latest_end > state.latestEnd)) out.push('späteste Endzeit');
  if (state.title && String(draft.title ?? '').replace(/[„“"]/g, '').trim().toLowerCase() !== state.title.toLowerCase()) out.push('Titel');
  return out;
}

export function grade(run) {
  const sc = scenarioById(run.scenario);
  const g = run.condition === 'single' ? gradeSingle(sc, run.turns[0], { aborted: run.aborted }) : gradeRun(sc, run.turns, { aborted: run.aborted });
  const states = run.condition === 'single' ? [targetStates(sc).at(-1)] : targetStates(sc);
  const lastI = states.length - 1;
  g.draft_lenient_final = !run.aborted && run.turns.length === states.length && draftLenientFailures(states, lastI, run.turns[lastI]?.draft).length === 0;
  // EXPLORATION: a relapse where the model actively proposed the overruled value in that turn,
  // as opposed to an old card that simply stayed because no new proposal was made.
  g.relapse_active = (g.turns ?? []).some((t, i) => t.stale && run.turns[i]?.proposal);
  // RE-GRADING, found after the run: the system prompt defines `proposal: null` as "no proposal
  // possible right now", the app kept the old card instead. Here null withdraws the card.
  let cur = null;
  const withdrawn = run.turns.map((t) => { if (!t.errors?.length) cur = t.proposal; return { ...t, current: cur }; });
  const g2 = run.condition === 'single' ? gradeSingle(sc, withdrawn[0], { aborted: run.aborted }) : gradeRun(sc, withdrawn, { aborted: run.aborted });
  g.pass_withdrawn = g2.pass;
  g.relapse_withdrawn = Boolean(g2.relapse_any);
  g.fine_but_failed_withdrawn = Boolean(g2.every_answer_fine_but_failed);
  return g;
}

const count = (list, f) => list.filter(f).length;

// D/E: what happened to the operations and proposals. Zero for A–C.
const REASONS = [['format', /^Format/], ['quote', /^Zitat steht nicht/], ['short_quote', /^Zitat fehlt/], ['no_message', /^Nachricht/], ['protected', /^Vorgabe aus Nachricht|entfernt, Wiederaufnehmen/], ['no_basis', /^Schluss ohne (Grundlage|Begründung)|^Grundlage|sich selbst/], ['not_in_state', /^nicht im Stand/], ['bad_value', /./]];
const reasonOf = (r) => REASONS.find(([, re]) => re.test(r.reason))[0];
const DAY_WORD = { Mo: 'montag', Di: 'dienstag', Mi: 'mittwoch', Do: 'donnerstag', Fr: 'freitag' };
// EXPLORATION for the known hole of the deletion rule: a said exclusion of a day was removed
// with a quote that does not mention that day (e.g. "ohne die Externen" for Thursday).
const namesDay = (o) => normQuote(o.quote).includes(DAY_WORD[o.value]) || new RegExp(`\\b${o.value}\\b`, 'i').test(o.quote ?? '');
const unrelatedDay = (kind) => (t) => (t.applied_ops ?? []).filter((o) => o.op === kind && o.field === 'excluded_days' && o.origin === 'said' && !namesDay(o)).length;
// D/E primary rule (prereg-v3): a run with an aborted conversation or any invalid output fails.
const STRICT = set === 'provenance';
const passed = (e) => e.g.pass && !(STRICT && unusable(e));
const sumTurns = (all, f) => all.reduce((s, e) => s + e.run.turns.reduce((a, t) => a + f(t), 0), 0);
function stateCounts(all) {
  const rejected = all.flatMap((e) => e.run.turns.flatMap((t) => t.rejected_ops ?? []));
  return {
    ops_applied: sumTurns(all, (t) => t.applied_ops?.length ?? 0),
    ops_rejected: rejected.length,
    ops_rejected_by_reason: Object.fromEntries(REASONS.map(([k]) => [k, rejected.filter((r) => reasonOf(r) === k).length])),
    runs_with_rejected_ops: count(all, (e) => e.run.turns.some((t) => t.rejected_ops?.length)),
    auto_removed: sumTurns(all, (t) => t.auto_removed?.length ?? 0),
    unrelated_day_removals: sumTurns(all, unrelatedDay('remove')),
    unrelated_day_adds: sumTurns(all, unrelatedDay('add')),
    returned_on_excluded_day: sumTurns(all, (t) => (t.proposal_check?.violations.some((v) => /ist ausgeschlossen/.test(v)) ? 1 : 0)),
    retry_ops_ignored: sumTurns(all, (t) => t.proposal_check?.retry_ops_ignored ?? 0),
    proposals_returned: sumTurns(all, (t) => (t.proposal_check ? 1 : 0)),
    retry_valid: sumTurns(all, (t) => (t.proposal_check?.retry_valid ? 1 : 0)),
    retry_failed: sumTurns(all, (t) => (t.proposal_check && !t.proposal_check.retry_valid ? 1 : 0)),
    retry_invalid_output: sumTurns(all, (t) => (t.proposal_check?.retry_invalid_output ? 1 : 0)),
    runs_with_returned_proposal: count(all, (e) => e.run.turns.some((t) => t.proposal_check)),
  };
}

export function cell(all) {
  const entries = EXCLUDE ? all.filter((e) => !unusable(e)) : all;
  const usable = all.filter((e) => !unusable(e));
  const n = entries.length;
  const c = count(entries, passed);
  const turnsN = Math.max(0, ...entries.map((e) => e.g.turns.length));
  return {
    n,
    pass: c,
    pass_at_1: passAt1(n, c),
    wilson: wilson(n, c),
    pass_hat: Object.fromEntries(KS.map((k) => [k, passHatK(n, c, k)])),
    relapse_any: count(entries, (e) => e.g.relapse_any),
    stale_final: count(entries, (e) => e.g.stale_final),
    relapse_active: count(entries, (e) => e.g.relapse_active),
    pass_withdrawn: count(entries, (e) => e.g.pass_withdrawn),
    relapse_withdrawn: count(entries, (e) => e.g.relapse_withdrawn),
    fine_but_failed_withdrawn: count(entries, (e) => e.g.fine_but_failed_withdrawn),
    every_fine_but_failed: count(entries, (e) => e.g.every_answer_fine_but_failed),
    draft_ok_final: count(entries, (e) => e.g.draft_ok_final),
    draft_lenient_final: count(entries, (e) => e.g.draft_lenient_final),
    excluded: all.length - n,
    n_usable: usable.length,
    pass_usable: count(usable, (e) => e.g.pass),
    unusable: all.length - usable.length,
    ...stateCounts(all),
    aborted: count(all, (e) => e.run.aborted),
    invalid_outputs: sumTurns(all, invalidIn),
    tainted: all.reduce((s, e) => s + count(e.run.turns, (t) => t.tainted), 0),
    calendar_final: count(entries, (e) => e.g.turns.at(-1)?.stateFails?.some((f) => f.check === 'calendar')),
    per_turn: Array.from({ length: turnsN }, (_, i) => ({
      local_ok: count(entries, (e) => e.g.turns[i]?.local_ok),
      state_ok: count(entries, (e) => e.g.turns[i]?.state_ok),
      stale: count(entries, (e) => e.g.turns[i]?.stale),
      draft_ok: count(entries, (e) => e.g.turns[i] && !e.g.turns[i].draftFails?.length),
    })),
    cost_usd: all.reduce((s, e) => s + priced(e), 0),
    calls: sumTurns(all, (t) => 1 + (t.attempts?.length ?? 0)),
    input_tokens: all.reduce((s, e) => s + e.run.turns.reduce((a, t) => a + (t.usage?.input_tokens ?? 0) + (t.usage?.cache_read_input_tokens ?? 0) + (t.usage?.cache_creation_input_tokens ?? 0), 0), 0),
    output_tokens: all.reduce((s, e) => s + e.run.turns.reduce((a, t) => a + (t.usage?.output_tokens ?? 0), 0), 0),
  };
}

// A compact transcript for the page: what the user saw plus the grading per turn.
function transcript(e) {
  return {
    rep: e.run.rep,
    pass: e.g.pass,
    aborted: e.run.aborted,
    turns: e.run.turns.map((t, i) => ({
      message: t.message,
      reply: t.reply,
      proposal: t.proposal,
      current: t.current,
      draft: t.draft,
      errors: t.errors,
      grade: e.g.turns[i] && { local_ok: e.g.turns[i].local_ok, state_ok: e.g.turns[i].state_ok, stale: e.g.turns[i].stale, fails: e.g.turns[i].stateFails, local_fails: e.g.turns[i].localFails, draft_fails: e.g.turns[i].draftFails },
    })),
  };
}

function pick(entries) {
  const sorted = [...entries].sort((a, b) => a.run.rep - b.run.rep);
  const fails = sorted.filter((e) => !e.g.pass);
  const passes = sorted.filter((e) => e.g.pass);
  // prefer failures that show the effect: a relapse first, then any failure
  const relapses = fails.filter((e) => e.g.relapse_any);
  return [...new Set([...relapses.slice(0, 2), ...fails.slice(0, 2), ...passes.slice(0, 2)])].slice(0, 4);
}

const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)} %`);
const frac = (c) => `${c.pass}/${c.n}`;

function markdown(summary) {
  const lines = [];
  for (const m of summary.models) {
    lines.push(`**${m.key}** (\`${m.model}\`, Effort ${m.effort}): bestandene Läufe pro Zelle (geplant ${m.reps ?? summary.reps}), dahinter pass^8`, '');
    lines.push(`| Szenario | ${CONDS.map((c) => (c === 'single' ? 'Einzelnachricht' : `${c}: ${LABELS.find((x) => x.id === c).label}`)).join(' | ')} |`);
    lines.push(`|---|${CONDS.map(() => '---').join('|')}|`);
    for (const sc of SCENARIOS) {
      lines.push(`| \`${sc.id}\` | ${CONDS.map((c) => { const x = summary.cells[m.key]?.[sc.id]?.[c]; return x ? `${frac(x)} · ${x.pass_hat[8] == null ? '–' : x.pass_hat[8].toFixed(2)}` : '–'; }).join(' | ')} |`);
    }
    lines.push(`| **alle vier** | ${CONDS.map((c) => { const x = summary.pooled[m.key]?.[c]; return x ? `**${frac(x)}** (${pct(x.wilson[0])}–${pct(x.wilson[1])})` : '–'; }).join(' | ')} |`, '');
  }
  lines.push('Rückfall (ein überholter Wunsch taucht in irgendeinem Turn wieder auf) und „jeder Vorschlag passte zur letzten Nachricht, das Gespräch trotzdem nicht“, gepoolt über die vier Szenarien:', '');
  const cols = [['relapse_any', 'Rückfall'], ['relapse_active', 'davon aktiv neu vorgeschlagen (Exploration)'], ['pass_withdrawn', 'bestanden, wenn null die Karte zurückzieht (Nachbewertung)'], ['relapse_withdrawn', 'Rückfall, wenn null zurückzieht'], ['every_fine_but_failed', 'jeder Vorschlag passte, Ergebnis falsch'], ['draft_ok_final', 'Entwurf stimmt (streng)'], ['draft_lenient_final', 'Entwurf stimmt (mild, Exploration)']];
  lines.push(`| Modell | ${cols.flatMap(([, label]) => MULTI.map((c) => `${c}: ${label}`)).join(' | ')} |`);
  lines.push(`|---|${cols.flatMap(() => MULTI.map(() => '---')).join('|')}|`);
  for (const m of summary.models) {
    const p = summary.pooled[m.key] ?? {};
    lines.push(`| ${m.key} | ${cols.flatMap(([key]) => MULTI.map((c) => (p[c] ? `${p[c][key]}/${p[c].n}` : '–'))).join(' | ')} |`);
  }
  if (!EXCLUDE && EXTRA) {
    lines.push('', 'Stand und Prüfung, gepoolt über die vier Szenarien (Operationen und Vorschläge über alle Turns):', '');
    lines.push('| Modell | Bed. | bestanden | ohne unbrauchbare Läufe | ungült. Ausgaben | abgebr. | Ops übernommen | Ops abgelehnt | davon Zitat falsch | davon geschützte Vorgabe | davon Schluss ohne Grundlage | davon Format | Läufe mit Ablehnung | Schlüsse auto. entfernt | Tag-Ausschluss mit fremdem Zitat entfernt / angelegt | Vorschläge zurückgewiesen | davon auf ausgeschl. Tag | 2. Versuch gültig | 2. Versuch ungültig |');
    lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const m of summary.models) {
      for (const c of MULTI) {
        const x = summary.pooled[m.key]?.[c];
        if (x) lines.push(`| ${m.key} | ${c} | ${x.pass}/${x.n} | ${x.pass_usable}/${x.n_usable} | ${x.invalid_outputs} | ${x.aborted} | ${x.ops_applied} | ${x.ops_rejected} | ${x.ops_rejected_by_reason.quote} | ${x.ops_rejected_by_reason.protected} | ${x.ops_rejected_by_reason.no_basis} | ${x.ops_rejected_by_reason.format} | ${x.runs_with_rejected_ops} | ${x.auto_removed} | ${x.unrelated_day_removals} / ${x.unrelated_day_adds} | ${x.proposals_returned} | ${x.returned_on_excluded_day} | ${x.retry_valid} | ${x.retry_failed} |`);
      }
    }
  }
  if (EXCLUDE) {
    lines.push('', 'Nicht gewertet (abgebrochen oder mit mindestens einer ungültigen Ausgabe), pro Modell und Bedingung:', '');
    lines.push(`| Modell | ${CONDS.map((c) => (c === 'single' ? 'Einzelnachricht' : c)).join(' | ')} |`, `|---|${CONDS.map(() => '---').join('|')}|`);
    for (const m of summary.models) lines.push(`| ${m.key} | ${CONDS.map((c) => { const x = summary.pooled[m.key]?.[c]; return x ? `${x.excluded} (${x.aborted} abgebr., ${x.invalid_outputs} ungült. Ausg.)` : '–'; }).join(' | ')} |`);
  }
  const cost = EXTRA ? `Kosten geschätzt aus den von \`claude -p\` gemeldeten Tokens × Listenpreis des Gateways: ${summary.totals.cost_usd.toFixed(2)} $.` : `Kosten für die Claude-Modelle laut \`claude -p\`: ${summary.totals.cost_usd.toFixed(2)} $ (Listenpreis-Äquivalent).`;
  lines.push('', `${summary.totals.runs} Gespräche, ${summary.totals.calls} Modellaufrufe, davon ${summary.totals.invalid_outputs} ungültige Ausgaben, ${summary.totals.aborted} abgebrochene Läufe, ${summary.totals.tainted} Antworten mit Tool-Nutzung. ${cost} Gelaufen ${summary.ran_from.slice(0, 10)} bis ${summary.ran_to.slice(0, 10)}, Stand \`${summary.core_sha}\`.`);
  return lines.join('\n');
}

export function build(runs) {
  const entries = runs.map((run) => ({ run, g: grade(run) }));
  const models = MODELS.filter((m) => entries.some((e) => e.run.model_key === m.key));
  const cells = {};
  const pooled = {};
  const transcripts = {};
  for (const m of models) {
    cells[m.key] = {};
    pooled[m.key] = {};
    transcripts[m.key] = {};
    for (const c of CONDS) {
      const mine = entries.filter((e) => e.run.model_key === m.key && e.run.condition === c);
      if (mine.length) pooled[m.key][c] = { ...cell(mine), per_turn: undefined };
    }
    for (const sc of SCENARIOS) {
      cells[m.key][sc.id] = {};
      transcripts[m.key][sc.id] = {};
      for (const c of CONDS) {
        const mine = entries.filter((e) => e.run.model_key === m.key && e.run.scenario === sc.id && e.run.condition === c);
        if (!mine.length) continue;
        cells[m.key][sc.id][c] = cell(mine);
        transcripts[m.key][sc.id][c] = { reps: mine.map((e) => ({ rep: e.run.rep, pass: e.g.pass, relapse: e.g.relapse_any })).sort((a, b) => a.rep - b.rep), runs: pick(mine).map(transcript) };
      }
    }
  }
  const times = runs.flatMap((r) => [r.started_at, r.finished_at]).filter(Boolean).sort();
  const summary = {
    generated_by: 'src/report.mjs',
    set,
    prompt_version: FREEZE.files ? 'v1' : null,
    core_sha: FREEZE.core_sha,
    system_sha: FREEZE.system_sha,
    reps: PARAMS.reps,
    ran_from: times[0] ?? '',
    ran_to: times.at(-1) ?? '',
    models: models.map(({ key, model, provider, effort, reps }) => ({ key, model, provider, effort, reps })),
    conditions: LABELS.filter((c) => CONDS.includes(c.id)),
    scenarios: SCENARIOS.map((s) => ({ id: s.id, title: s.title, summary: s.summary, lure: s.lure, turns: s.turns.length })),
    cells,
    pooled,
    totals: {
      runs: runs.length,
      calls: sumTurns(entries, (t) => 1 + (t.attempts?.length ?? 0)),
      invalid_outputs: sumTurns(entries, invalidIn),
      aborted: count(runs, (r) => r.aborted),
      tainted: entries.reduce((s, e) => s + count(e.run.turns, (t) => t.tainted), 0),
      cost_usd: entries.reduce((s, e) => s + priced(e), 0),
      excluded: count(entries, unusable),
      core_sha_mismatch: count(runs, (r) => r.core_sha !== FREEZE.core_sha),
    },
  };
  return { summary, transcripts, markdown: markdown(summary) };
}

function main() {
  const runs = loadRuns();
  if (!runs.length) throw new Error(`no runs in ${RAW}`);
  const { summary, transcripts, markdown: md } = build(runs);
  mkdirSync(join(ROOT, 'data', 'results'), { recursive: true });
  writeFileSync(join(ROOT, 'data', 'results', `summary-${set}.json`), `${JSON.stringify(summary, null, 1)}\n`);
  if (set === 'main') {
    mkdirSync(join(ROOT, 'site', 'data'), { recursive: true });
    writeFileSync(join(ROOT, 'site', 'data', 'results.json'), JSON.stringify(summary));
    writeFileSync(join(ROOT, 'site', 'data', 'transcripts.json'), JSON.stringify(transcripts));
    const readme = join(ROOT, 'README.md');
    const text = readFileSync(readme, 'utf8');
    const START = '<!-- results:start -->';
    const END = '<!-- results:end -->';
    if (text.includes(START)) writeFileSync(readme, `${text.slice(0, text.indexOf(START) + START.length)}\n${md}\n${text.slice(text.indexOf(END))}`);
  }
  console.log(md);
  if (summary.totals.core_sha_mismatch) console.warn(`WARNING: ${summary.totals.core_sha_mismatch} runs from another core state`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
export { targetStates };
