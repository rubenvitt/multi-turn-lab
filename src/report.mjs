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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const set = process.argv.includes('--set') ? process.argv[process.argv.indexOf('--set') + 1] : 'main';
const RAW = join(ROOT, 'data', 'raw', set);
const PARAMS = JSON.parse(readFileSync(join(ROOT, 'prompts', 'v1', 'params.json'), 'utf8'));
const FREEZE = JSON.parse(readFileSync(join(ROOT, 'prompts', 'v1', 'freeze.json'), 'utf8'));
const CONDS = [...PARAMS.conditions, 'single'];
const KS = [1, 4, 8];
// Extra sets (added after the main run): aborted runs and runs with an invalid output are neither
// passed nor failed. They leave the denominator and are counted on their own. Main keeps its rule.
const EXTRA = set !== 'main';
const MODELS = PARAMS.sets?.[set] ?? PARAMS.models;
const unusable = (e) => e.run.aborted || e.run.turns.some((t) => t.errors?.length);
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

export function cell(all) {
  const entries = EXTRA ? all.filter((e) => !unusable(e)) : all;
  const n = entries.length;
  const c = count(entries, (e) => e.g.pass);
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
    aborted: count(all, (e) => e.run.aborted),
    invalid_outputs: all.reduce((s, e) => s + count(e.run.turns, (t) => t.errors?.length), 0),
    tainted: all.reduce((s, e) => s + count(e.run.turns, (t) => t.tainted), 0),
    calendar_final: count(entries, (e) => e.g.turns.at(-1)?.stateFails?.some((f) => f.check === 'calendar')),
    per_turn: Array.from({ length: turnsN }, (_, i) => ({
      local_ok: count(entries, (e) => e.g.turns[i]?.local_ok),
      state_ok: count(entries, (e) => e.g.turns[i]?.state_ok),
      stale: count(entries, (e) => e.g.turns[i]?.stale),
      draft_ok: count(entries, (e) => e.g.turns[i] && !e.g.turns[i].draftFails?.length),
    })),
    cost_usd: all.reduce((s, e) => s + priced(e), 0),
    calls: all.reduce((s, e) => s + e.run.turns.length, 0),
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
    lines.push(`| Szenario | ${CONDS.map((c) => (c === 'single' ? 'Einzelnachricht' : `${c}: ${CONDITIONS.find((x) => x.id === c).label}`)).join(' | ')} |`);
    lines.push(`|---|${CONDS.map(() => '---').join('|')}|`);
    for (const sc of SCENARIOS) {
      lines.push(`| \`${sc.id}\` | ${CONDS.map((c) => { const x = summary.cells[m.key]?.[sc.id]?.[c]; return x ? `${frac(x)} · ${x.pass_hat[8] == null ? '–' : x.pass_hat[8].toFixed(2)}` : '–'; }).join(' | ')} |`);
    }
    lines.push(`| **alle vier** | ${CONDS.map((c) => { const x = summary.pooled[m.key]?.[c]; return x ? `**${frac(x)}** (${pct(x.wilson[0])}–${pct(x.wilson[1])})` : '–'; }).join(' | ')} |`, '');
  }
  lines.push('Rückfall (ein überholter Wunsch taucht in irgendeinem Turn wieder auf) und „jeder Vorschlag passte zur letzten Nachricht, das Gespräch trotzdem nicht“, gepoolt über die vier Szenarien:', '');
  const cols = [['relapse_any', 'Rückfall'], ['relapse_active', 'davon aktiv neu vorgeschlagen (Exploration)'], ['pass_withdrawn', 'bestanden, wenn null die Karte zurückzieht (Nachbewertung)'], ['relapse_withdrawn', 'Rückfall, wenn null zurückzieht'], ['every_fine_but_failed', 'jeder Vorschlag passte, Ergebnis falsch'], ['draft_ok_final', 'Entwurf stimmt (streng)'], ['draft_lenient_final', 'Entwurf stimmt (mild, Exploration)']];
  lines.push(`| Modell | ${cols.flatMap(([, label]) => PARAMS.conditions.map((c) => `${c}: ${label}`)).join(' | ')} |`);
  lines.push(`|---|${cols.flatMap(() => PARAMS.conditions.map(() => '---')).join('|')}|`);
  for (const m of summary.models) {
    const p = summary.pooled[m.key] ?? {};
    lines.push(`| ${m.key} | ${cols.flatMap(([key]) => PARAMS.conditions.map((c) => (p[c] ? `${p[c][key]}/${p[c].n}` : '–'))).join(' | ')} |`);
  }
  if (EXTRA) {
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
    conditions: CONDITIONS,
    scenarios: SCENARIOS.map((s) => ({ id: s.id, title: s.title, summary: s.summary, lure: s.lure, turns: s.turns.length })),
    cells,
    pooled,
    totals: {
      runs: runs.length,
      calls: entries.reduce((s, e) => s + e.run.turns.length, 0),
      invalid_outputs: entries.reduce((s, e) => s + count(e.run.turns, (t) => t.errors?.length), 0),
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
