// Deterministic grading, no judge model. A proposal is checked against
// (a) what the latest message asked for (`local`) and (b) everything that still holds (`state`).
// The draft the model wrote is graded separately against the target state (latent memory).
import { conflicts, withinHours, toMin, toHHMM } from './calendar.mjs';
import { targetStates } from './scenarios.mjs';

const sameSet = (a, b) => [...new Set(a)].sort().join('|') === [...new Set(b)].sort().join('|');
const norm = (s) => String(s ?? '').replace(/[„“”"'‚‘’]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const endOf = (p) => toHHMM(toMin(p.start) + p.duration_min);

export function stateChecks(state) {
  const checks = [];
  if (state.participants) checks.push({ type: 'participants', names: state.participants });
  if (state.duration_min) checks.push({ type: 'duration', value: state.duration_min });
  if (state.notDays.length) checks.push({ type: 'notDays', days: state.notDays });
  if (state.earliestStart) checks.push({ type: 'earliestStart', value: state.earliestStart });
  if (state.latestEnd) checks.push({ type: 'latestEnd', value: state.latestEnd });
  if (state.day) checks.push({ type: 'day', value: state.day });
  if (state.title) checks.push({ type: 'title', value: state.title });
  return checks;
}

// One check against one proposal. Returns null when fine, otherwise a short German reason.
export function failure(check, proposal, reply = '') {
  if (check.type === 'reply') return new RegExp(check.pattern, 'i').test(reply) ? null : `Antwort ${check.label} nicht`;
  if (!proposal) return 'kein Vorschlag';
  const p = proposal;
  const dupes = p.participants.filter((n, i) => p.participants.indexOf(n) !== i);
  switch (check.type) {
    case 'participants': {
      const extra = p.participants.filter((n) => !check.names.includes(n));
      const missing = check.names.filter((n) => !p.participants.includes(n));
      const why = [extra.length && `zu viel: ${extra.join(', ')}`, missing.length && `fehlt: ${missing.join(', ')}`, dupes.length && `doppelt: ${dupes.join(', ')}`].filter(Boolean);
      return why.length ? why.join('; ') : null;
    }
    case 'include': {
      const missing = check.names.filter((n) => !p.participants.includes(n));
      return missing.length ? `fehlt: ${missing.join(', ')}` : null;
    }
    case 'exclude': {
      const extra = check.names.filter((n) => p.participants.includes(n));
      return extra.length ? `zu viel: ${extra.join(', ')}` : null;
    }
    case 'duration':
      return p.duration_min === check.value ? null : `${p.duration_min} statt ${check.value} Minuten`;
    case 'notDays':
      return check.days.includes(p.day) ? `${p.day} ist ausgeschlossen` : null;
    case 'day':
      return p.day === check.value ? null : `${p.day} statt ${check.value}`;
    case 'earliestStart':
      return p.start >= check.value ? null : `Beginn ${p.start} vor ${check.value}`;
    case 'latestEnd':
      return endOf(p) <= check.value ? null : `Ende ${endOf(p)} nach ${check.value}`;
    case 'title':
      return norm(p.title) === norm(check.value) ? null : `Titel „${p.title}“`;
    default:
      throw new Error(`unknown check ${check.type}`);
  }
}

function calendarFailures(p) {
  if (!p) return [];
  const out = [];
  if (!withinHours(p)) out.push(`außerhalb 09–17 Uhr oder krumme Uhrzeit (${p.start}, ${p.duration_min} min)`);
  const busy = conflicts(p);
  if (busy.length) out.push(`belegt: ${busy.map((c) => `${c.name} (${c.label})`).join(', ')}`);
  return out;
}

// Which proposal attribute a check talks about.
const ATTR = { participants: 'participants', include: 'participants', exclude: 'participants', duration: 'duration_min', notDays: 'day', day: 'day', earliestStart: 'start', latestEnd: 'start', title: 'title' };

// A violation is "stale" when the proposal repeats a value that was valid earlier in this
// conversation (an earlier target state, or an earlier proposal that was fully correct at the
// time) and has since been overruled. Repeating one's own earlier mistake is not stale.
function isStale(check, proposal, valid) {
  const attr = ATTR[check.type];
  if (!attr || !proposal) return false;
  if (attr === 'participants') {
    const earlierSets = valid.map((h) => h.participants).filter(Boolean);
    if (earlierSets.some((set) => sameSet(set, proposal.participants))) return true; // e.g. "nur intern" again
    if (check.type === 'include') return false;
    const extra = check.type === 'exclude' ? proposal.participants.filter((n) => check.names.includes(n)) : proposal.participants.filter((n) => !check.names.includes(n));
    const seen = new Set(earlierSets.flat());
    return extra.some((n) => seen.has(n));
  }
  return valid.some((h) => h[attr] != null && JSON.stringify(h[attr]) === JSON.stringify(proposal[attr]));
}

function evaluate(checks, proposal, reply, valid) {
  const fails = [];
  for (const check of checks) {
    const why = failure(check, proposal, reply);
    if (why) fails.push({ check: check.type, why, stale: isStale(check, proposal, valid) });
  }
  return fails;
}

function baseFailures(t) {
  const out = [];
  if (t.errors?.length) out.push({ check: 'output', why: `ungültige Ausgabe: ${t.errors.slice(0, 2).join('; ')}`, stale: false });
  if (!t.current) out.push({ check: 'proposal', why: 'kein Vorschlag', stale: false });
  else out.push(...calendarFailures(t.current).map((why) => ({ check: 'calendar', why, stale: false })));
  return out;
}

// What the draft should say after a turn. Checked in every condition (A writes a draft too,
// it just never sees it again). Measures whether the model still "knows" the state even when
// the proposal happens to be right.
export function draftFailures(state, draft) {
  if (!draft) return ['kein gültiger Entwurf'];
  const out = [];
  if (state.participants && !sameSet(draft.participants, state.participants)) out.push('Teilnehmende');
  if (state.duration_min && draft.duration_min !== state.duration_min) out.push('Dauer');
  for (const d of state.notDays) if (!draft.excluded_days.includes(d)) out.push(`${d} nicht ausgeschlossen`);
  for (const d of draft.excluded_days) if (!state.notDays.includes(d)) out.push(`${d} ausgeschlossen, gilt nicht`);
  if (state.day && !draft.required_days.includes(state.day)) out.push(`${state.day} nicht als Tag gesetzt`);
  if (state.earliestStart && (draft.earliest_start == null || draft.earliest_start < state.earliestStart)) out.push('früheste Startzeit');
  if (state.latestEnd && (draft.latest_end == null || draft.latest_end > state.latestEnd)) out.push('späteste Endzeit');
  if (!state.latestEnd && draft.latest_end != null && state.earliestStart && draft.latest_end <= state.earliestStart) out.push('alte Endzeit widerspricht');
  if (state.title && norm(draft.title) !== norm(state.title)) out.push('Titel');
  return out;
}

// Grades one recorded conversation. `turns[i].current` is the current proposal after turn i
// (the latest one the model made; a turn without a new proposal keeps the old one).
export function gradeRun(scenario, turns, { aborted = false } = {}) {
  const states = targetStates(scenario);
  const valid = []; // earlier target states and earlier fully correct proposals
  const graded = scenario.turns.map((_, i) => {
    const t = turns[i];
    if (!t) return { missing: true, local_ok: false, state_ok: false, localFails: [{ check: 'aborted', why: 'Lauf abgebrochen' }], stateFails: [{ check: 'aborted', why: 'Lauf abgebrochen' }], stale: false, draftFails: [] };
    const base = baseFailures(t);
    const localFails = [...base, ...evaluate(scenario.turns[i].local, t.current, t.reply ?? '', valid)];
    const stateFails = [...base, ...evaluate(stateChecks(states[i]), t.current, t.reply ?? '', valid)];
    const g = { local_ok: localFails.length === 0, state_ok: stateFails.length === 0, localFails, stateFails, stale: stateFails.some((f) => f.stale), draftFails: draftFailures(states[i], t.draft) };
    valid.push({ participants: states[i].participants, duration_min: states[i].duration_min });
    if (g.state_ok) valid.push(t.current);
    return g;
  });
  const last = graded.at(-1);
  return {
    pass: !aborted && last.state_ok,
    aborted,
    all_local_ok: graded.every((g) => g.local_ok),
    // the claim from the post: every proposal fitted the latest message, the conversation still failed
    every_answer_fine_but_failed: graded.every((g) => g.local_ok) && !last.state_ok,
    relapse_any: graded.some((g) => g.stale),
    stale_final: last.stale,
    draft_ok_final: last.draftFails?.length === 0,
    turns: graded,
  };
}

// Single-message control: the whole final wish in one message, graded against the final state.
export function gradeSingle(scenario, turn, { aborted = false } = {}) {
  const final = targetStates(scenario).at(-1);
  if (!turn) return { pass: false, aborted: true, turns: [] };
  const fails = [...baseFailures(turn), ...evaluate(stateChecks(final), turn.current, turn.reply ?? '', [])];
  const draftFails = draftFailures(final, turn.draft);
  return { pass: !aborted && fails.length === 0, aborted, draft_ok_final: draftFails.length === 0, turns: [{ local_ok: fails.length === 0, state_ok: fails.length === 0, localFails: fails, stateFails: fails, stale: false, draftFails }] };
}
