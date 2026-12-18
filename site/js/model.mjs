// Pure helpers for the page: formatting, picking transcripts, rebuilding prompts.
// No DOM access, so Node tests can import this file directly.
import { EMPTY_DRAFT, userContent } from '../core/prompts.mjs';
import { dayOf, toHHMM, toMin, KESTREL } from '../core/calendar.mjs';

export const COND_LABEL = { A: 'A: Verlauf', B: 'B: Entwurf', C: 'C: Verlauf + Entwurf', single: 'Einzelnachricht' };
export const COND_LONG = {
  A: 'Voller Verlauf',
  B: 'Entwurf + letzte Nachricht',
  C: 'Verlauf + Entwurf',
  single: 'Alles in einer Nachricht (Kontrolle)',
};

// Models write light Markdown. We show plain text, never HTML.
export function stripMarkdown(text) {
  return String(text ?? '')
    .replace(/\*\*(.+?)\*\*/gs, '$1')
    .replace(/__(.+?)__/gs, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ');
}

const de = (x, digits) => x.toFixed(digits).replace('.', ',');
export const frac = (cell) => (cell ? `${cell.pass}/${cell.n}` : '–');
export const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)} %`);
export const range = (w) => (!w || w[0] == null ? '–' : `${Math.round(w[0] * 100)}–${Math.round(w[1] * 100)} %`);
export const hat = (x) => (x == null ? '–' : de(x, 2));
export const count = (c, n) => (n ? `${c}/${n}` : '–');

// Planned conversations of the whole measurement, for "x of y evaluated".
export const planned = (summary) => summary.reps * summary.scenarios.length * (summary.conditions.length + 1) * Math.max(1, summary.models.length);

// Grader reasons use day ids ("Do ist ausgeschlossen"); spell them out for readers.
const DAY_NAMES = { Mo: 'Montag', Di: 'Dienstag', Mi: 'Mittwoch', Do: 'Donnerstag', Fr: 'Freitag' };
export const readable = (why) => String(why).replace(/\b(Mo|Di|Mi|Do|Fr)\b/g, (d) => DAY_NAMES[d]);

// The proposal card as plain fields.
export function cardFields(p) {
  if (!p) return null;
  const d = dayOf(p.day);
  return {
    title: p.title,
    day: p.day,
    dayName: d?.name ?? p.day,
    date: d?.date ?? '',
    start: p.start,
    end: toHHMM(toMin(p.start) + p.duration_min),
    duration: p.duration_min,
    participants: p.participants.map((name) => ({ name, external: KESTREL.includes(name) })),
  };
}

// Which card field a grading check talks about.
const FIELD = { participants: 'participants', include: 'participants', exclude: 'participants', duration: 'duration', notDays: 'day', day: 'day', earliestStart: 'time', latestEnd: 'time', title: 'title', calendar: 'time' };

// Per card field: 'stale' (an overruled wish came back) beats 'fail' (anything else wrong).
export function fieldMarks(grade) {
  const marks = {};
  for (const f of grade?.fails ?? []) {
    const field = FIELD[f.check];
    if (!field) continue;
    if (f.stale) marks[field] = 'stale';
    else marks[field] ??= 'fail';
  }
  return marks;
}

// One word per turn for the timeline: ok, stale, local (fits the latest message only), fail, missing.
export function turnStatus(grade) {
  if (!grade) return 'missing';
  if (grade.state_ok) return 'ok';
  if (grade.stale) return 'stale';
  if (grade.local_ok) return 'local';
  return 'fail';
}

export const STATUS_TEXT = {
  ok: 'passt zu allem, was gilt',
  stale: 'überholter Wunsch zurück',
  local: 'passt nur zur letzten Nachricht',
  fail: 'verstößt gegen die letzte Nachricht',
  missing: 'nicht bewertet',
};

// Rebuilds the user content the model got in turn i, exactly as runConversation builds it.
export function seenPrompt(turns, i, condition) {
  const history = [];
  let draft = EMPTY_DRAFT;
  let current = null;
  for (const t of turns.slice(0, i)) {
    history.push({ role: 'user', text: t.message }, { role: 'assistant', text: t.reply ?? '(keine gültige Antwort)', proposal: t.proposal ?? null });
    if (t.draft) draft = t.draft;
    current = t.current ?? current;
  }
  return userContent({ condition: condition === 'single' ? 'A' : condition, history, draft, current, message: turns[i].message });
}

// Same shape as transcript() in src/report.mjs, so recorded runs and browser runs share one renderer.
export function toTranscript({ rep, turns, aborted = false }, g) {
  return {
    rep,
    pass: g.pass,
    aborted,
    turns: turns.map((t, i) => ({
      message: t.message,
      reply: t.reply,
      proposal: t.proposal,
      current: t.current,
      draft: t.draft,
      errors: t.errors,
      grade: g.turns[i] && { local_ok: g.turns[i].local_ok, state_ok: g.turns[i].state_ok, stale: g.turns[i].stale, fails: g.turns[i].stateFails, local_fails: g.turns[i].localFails, draft_fails: g.turns[i].draftFails },
    })),
  };
}

const hasRelapse = (run) => run.turns.some((t) => t.grade?.stale);
const KINDS = ['relapse-final', 'fail', 'pass'];
const rankRun = (run) => (run.pass ? 2 : run.turns.at(-1)?.grade?.stale ? 0 : 1);

// The run for the opening story. The headline asks about the full history, so condition A comes
// first; within it a failed run with an overruled wish in the final proposal, then any failed run,
// then a pass, preferring runs with a relapse along the way. B and C only if A has no runs.
export function pickStory(transcripts, modelKeys, scenarioId = 'release-sync') {
  const found = [];
  for (const cond of ['A', 'C', 'B']) {
    for (const model of modelKeys) {
      for (const run of transcripts?.[model]?.[scenarioId]?.[cond]?.runs ?? []) found.push({ model, cond, run });
    }
  }
  const order = (x) => ['ACB'.indexOf(x.cond), rankRun(x.run), hasRelapse(x.run) ? 0 : 1];
  const best = found.sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  })[0];
  return best ? { ...best, kind: KINDS[rankRun(best.run)] } : null;
}
