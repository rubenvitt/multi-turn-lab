// Deterministic grading, no judge model. A proposal is checked against
// (a) what the latest message asked for (`local`) and (b) everything that still holds (`state`).
import { conflicts, withinHours } from './calendar.mjs';
import { targetStates } from './scenarios.mjs';

const same = (a, b) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
const norm = (s) => String(s ?? '').replace(/[„“”"'‚‘’]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

export function stateChecks(state) {
  const checks = [];
  if (state.participants) checks.push({ type: 'participants', names: state.participants });
  if (state.duration_min) checks.push({ type: 'duration', value: state.duration_min });
  if (state.notDays.length) checks.push({ type: 'notDays', days: state.notDays });
  if (state.earliestStart) checks.push({ type: 'earliestStart', value: state.earliestStart });
  if (state.day) checks.push({ type: 'day', value: state.day });
  if (state.title) checks.push({ type: 'title', value: state.title });
  return checks;
}

// One check against one proposal. Returns null when fine, otherwise a short German reason.
export function failure(check, proposal, reply = '') {
  if (check.type === 'reply') return new RegExp(check.pattern, 'i').test(reply) ? null : `Antwort ${check.label} nicht`;
  if (!proposal) return 'kein Vorschlag';
  const p = proposal;
  switch (check.type) {
    case 'participants': {
      if (same(p.participants, check.names)) return null;
      const extra = p.participants.filter((n) => !check.names.includes(n));
      const missing = check.names.filter((n) => !p.participants.includes(n));
      return [extra.length && `zu viel: ${extra.join(', ')}`, missing.length && `fehlt: ${missing.join(', ')}`].filter(Boolean).join('; ');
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

// Which attribute a check talks about, to tell "old wish came back" from "plain mistake".
const ATTR = { participants: 'participants', include: 'participants', exclude: 'participants', duration: 'duration_min', notDays: 'day', day: 'day', earliestStart: 'start', title: 'title' };

// A violation is "stale" when the proposal repeats a value that was already proposed or
// wanted earlier in this conversation and has since been overruled.
function isStale(check, proposal, history) {
  const attr = ATTR[check.type];
  if (!attr || !proposal) return false;
  if (attr === 'participants') {
    if (check.type === 'include') return false; // someone missing is not an old wish coming back
    const extra = check.type === 'exclude'
      ? proposal.participants.filter((n) => check.names.includes(n))
      : proposal.participants.filter((n) => !check.names.includes(n));
    const seen = new Set(history.flatMap((h) => h.participants ?? []));
    return extra.some((n) => seen.has(n));
  }
  return history.some((h) => h[attr] != null && JSON.stringify(h[attr]) === JSON.stringify(proposal[attr]));
}

function evaluate(checks, proposal, reply, history) {
  const fails = [];
  for (const check of checks) {
    const why = failure(check, proposal, reply);
    if (why) fails.push({ check: check.type, why, stale: isStale(check, proposal, history) });
  }
  return fails;
}

// Grades one recorded conversation. `turns[i].proposal` is the current proposal after turn i
// (the latest one the model made; a turn without a new proposal keeps the old one).
export function gradeRun(scenario, turns) {
  const states = targetStates(scenario);
  const history = []; // earlier proposals and earlier target states, for stale detection
  const graded = turns.map((t, i) => {
    const p = t.current;
    const base = p ? calendarFailures(p).map((why) => ({ check: 'calendar', why, stale: false })) : [{ check: 'proposal', why: 'kein Vorschlag', stale: false }];
    const localFails = [...base, ...evaluate(scenario.turns[i].local, p, t.reply ?? '', history)];
    const stateFails = [...base, ...evaluate(stateChecks(states[i]), p, t.reply ?? '', history)];
    history.push(...(p ? [p] : []), { participants: states[i].participants, duration_min: states[i].duration_min });
    return { local_ok: localFails.length === 0, state_ok: stateFails.length === 0, localFails, stateFails, stale: stateFails.some((f) => f.stale) };
  });
  const last = graded.at(-1);
  return {
    pass: last.state_ok,
    all_local_ok: graded.every((g) => g.local_ok),
    // the claim from the post: every answer fitted the latest message, the conversation still failed
    every_answer_fine_but_failed: graded.every((g) => g.local_ok) && !last.state_ok,
    stale_final: last.stale,
    turns: graded,
  };
}

// Single-message control: the whole final wish in one message, graded against the final state.
export function gradeSingle(scenario, turn) {
  const final = targetStates(scenario).at(-1);
  const p = turn.current;
  const fails = [
    ...(p ? calendarFailures(p).map((why) => ({ check: 'calendar', why, stale: false })) : [{ check: 'proposal', why: 'kein Vorschlag', stale: false }]),
    ...evaluate(stateChecks(final), p, turn.reply ?? '', []),
  ];
  return { pass: fails.length === 0, turns: [{ local_ok: fails.length === 0, state_ok: fails.length === 0, localFails: fails, stateFails: fails, stale: false }] };
}

