// Conditions D and E (added after the main and small runs, tag `prereg-v3`): the app keeps the
// state, the model only proposes operations on it, each with its origin.
//   D: full history + app-kept state with origin. The app validates every operation.
//   E: D + the app checks the proposal against Nele's stated constraints, once.
// Frozen separately (prompts/v1/freeze-provenance.json); the frozen v1 core stays untouched.
import { SYSTEM_PROMPT, PROPOSAL_SCHEMA, EMPTY_DRAFT, proposalCard, validate } from './prompts.mjs';
import { NAMES, DAY_IDS, ORGANIZER, dayOf, toMin, toHHMM } from './calendar.mjs';

export const STATE_CONDITIONS = [
  { id: 'D', label: 'Verlauf + Stand mit Herkunft', short: 'Stand' },
  { id: 'E', label: 'D + Prüfung des Vorschlags', short: 'Stand+Prüfung' },
];

export const LIST_FIELDS = ['participants', 'excluded_days', 'required_days'];
export const SCALAR_FIELDS = ['duration_min', 'earliest_start', 'latest_end', 'title'];
const FIELDS = [...LIST_FIELDS, ...SCALAR_FIELDS];
const FIELD_LABEL = { participants: 'Teilnehmende', excluded_days: 'ausgeschlossener Tag', required_days: 'Tag, der es sein soll', duration_min: 'Dauer', earliest_start: 'früheste Startzeit', latest_end: 'späteste Endzeit', title: 'Titel' };
const FIRST = ORGANIZER.split(' ')[0];

// Everything up to the output section is byte-identical to the v1 prompt (tested).
export const SYSTEM_PREFIX = SYSTEM_PROMPT.slice(0, SYSTEM_PROMPT.indexOf('Ausgabe als JSON:'));

export const SYSTEM_PROMPT_STATE = `${SYSTEM_PREFIX}Ausgabe als JSON:
- reply: deine Antwort an ${FIRST}.
- proposal: der aktuelle Vorschlag, oder null, wenn gerade keiner möglich ist.
- operations: Änderungen am Stand des Termins. Den Stand führt die App, du siehst ihn in jeder Nachricht. Du schreibst ihn nicht neu, du schlägst nur Änderungen vor. Ohne Änderung bleibt die Liste leer. Jede Änderung hat diese Felder:
  - op: add (Eintrag zu einer Liste hinzufügen), set (Einzelwert setzen) oder remove (Eintrag entfernen).
  - field: participants, excluded_days oder required_days (Listen, ein Eintrag pro Person oder Tag), duration_min, earliest_start, latest_end oder title (Einzelwerte). required_days sind Tage, die es sein sollen.
  - value: der Wert als Text: ein Name aus der Personenliste, ein Tag (Mo, Di, Mi, Do, Fr), die Dauer in Minuten als Zahl, eine Uhrzeit (HH:MM) oder der Titel. Bei remove eines Einzelwerts null.
  - origin: said, wenn ${FIRST} es gesagt hat, inferred, wenn es dein eigener Schluss ist.
  - message und quote, nur bei said: die Nummer von ${FIRST}s Nachricht und ein wörtliches Zitat aus genau dieser Nachricht. Sonst null.
  - reason und based_on, nur bei inferred: die Begründung und die Kennungen (id) der Einträge im Stand, auf die sich der Schluss stützt. Sonst null und leer. Ein Schluss braucht mindestens einen solchen Eintrag. Dass ${FIRST} teilnimmt, muss nicht in den Stand.

Regeln der App für den Stand:
- Ein Zitat muss wörtlich in der genannten Nachricht stehen.
- Einen Eintrag, den ${FIRST} gesagt hat, entfernt oder ändert die App nur, wenn die Änderung eine spätere Nachricht von ${FIRST} mit passendem Zitat nennt.
- Schlüsse stehen getrennt von ${FIRST}s Vorgaben. Fällt ein Eintrag weg, auf den sich ein Schluss stützt, entfernt die App den Schluss.
- Ungültige Änderungen verwirft die App. Welche und warum, steht in der nächsten Nachricht an dich.`;

const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

// Flat on purpose: one object type with nullable fields, no nested unions, so small models cope.
export const OPERATION_SCHEMA = object({
  op: { type: 'string', enum: ['add', 'set', 'remove'] },
  field: { type: 'string', enum: FIELDS },
  value: nullable({ type: 'string' }),
  origin: { type: 'string', enum: ['said', 'inferred'] },
  message: nullable({ type: 'integer' }),
  quote: nullable({ type: 'string' }),
  reason: nullable({ type: 'string' }),
  based_on: { type: 'array', items: { type: 'string' } },
});
export const STATE_OUTPUT_SCHEMA = object({ reply: { type: 'string' }, proposal: nullable(PROPOSAL_SCHEMA), operations: { type: 'array', items: OPERATION_SCHEMA } });

// Quote check: case, whitespace and quotation marks do not count (same normalization as the grader's titles).
export const normQuote = (s) => String(s ?? '').replace(/[„“”"'‚‘’«»]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const MIN_QUOTE = 3;

const entryId = (field, value) => (LIST_FIELDS.includes(field) ? `${field}:${value}` : field);

export function parseValue(field, raw) {
  const v = typeof raw === 'string' ? raw.trim() : raw;
  if (v == null || v === '') return { error: 'Wert fehlt' };
  if (field === 'participants') return NAMES.includes(v) ? { value: v } : { error: `„${v}“ ist keine bekannte Person` };
  if (field === 'excluded_days' || field === 'required_days') return DAY_IDS.includes(v) ? { value: v } : { error: `„${v}“ ist kein Tag (Mo bis Fr)` };
  if (field === 'duration_min') return /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 600 ? { value: Number(v) } : { error: `„${v}“ ist keine Dauer in Minuten` };
  if (field === 'earliest_start' || field === 'latest_end') return /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? { value: v } : { error: `„${v}“ ist keine Uhrzeit HH:MM` };
  return { value: v }; // title
}

// A said entry may only be removed or overwritten by a said operation that cites a later message.
// Exception: an entry created in this very turn may be corrected from the same message
// ("Kannst du Sofia noch dazunehmen? Ach nein, vergiss es").
const canOverride = (entry, op, turn) => entry.origin !== 'said' || (op.origin === 'said' && (op.message > entry.message || (op.message === entry.message && entry.turn === turn)));

function withoutCascade(state, ids) {
  const gone = new Set(ids);
  let rest = state.filter((e) => !gone.has(e.id));
  const auto = [];
  for (let changed = true; changed;) {
    changed = false;
    for (const e of rest) {
      if (e.origin === 'inferred' && e.based_on.some((b) => gone.has(b))) {
        gone.add(e.id);
        auto.push(e);
        changed = true;
      }
    }
    rest = rest.filter((e) => !gone.has(e.id));
  }
  return { state: rest, auto };
}

// Does `from` (following based_on) lead back to `id`? Prevents self-supporting inferences.
function reaches(state, from, id, seen = new Set()) {
  if (from === id) return true;
  if (seen.has(from)) return false;
  seen.add(from);
  const e = state.find((x) => x.id === from);
  return Boolean(e?.based_on?.some((b) => reaches(state, b, id, seen)));
}

// A said removal leaves a tombstone (origin `removed`, id `removed:<id>`, not shown to the model):
// bringing the value back needs a quote from a message after the removal.
const tombId = (id) => `removed:${id}`;

export const opLabel = (op) => `${op?.op} ${op?.field}${op?.value != null ? ` „${op.value}“` : ''}`;

// Applies the operations in order. `messages` are Nele's messages so far (1-based in `op.message`),
// `turn` is the 0-based turn. Returns the new state and what happened to each operation.
export function applyOperations(state, operations, { messages, turn }) {
  let s = [...state];
  const applied = [];
  const rejected = [];
  const autoRemoved = [];
  const reject = (op, reason) => rejected.push({ op, reason });
  for (const raw of operations ?? []) {
    const format = validate(raw, OPERATION_SCHEMA, 'op');
    if (format.length) { reject(raw, `Format: ${format.slice(0, 2).join('; ')}`); continue; }
    let op = raw;
    const scalar = SCALAR_FIELDS.includes(op.field);
    // add on a single value means set, set on a list means add: no rejection for wording alone
    if (scalar && op.op === 'add') op = { ...op, op: 'set' };
    if (!scalar && op.op === 'set') op = { ...op, op: 'add' };
    let value = null;
    if (!(scalar && op.op === 'remove')) {
      const parsed = parseValue(op.field, op.value);
      if (parsed.error) { reject(raw, parsed.error); continue; }
      value = parsed.value;
    }
    if (op.origin === 'said') {
      if (!Number.isInteger(op.message) || op.message < 1 || op.message > messages.length) { reject(raw, `Nachricht ${op.message ?? '(fehlt)'} gibt es nicht`); continue; }
      const q = normQuote(op.quote);
      if (q.replace(/\s/g, '').length < MIN_QUOTE) { reject(raw, 'Zitat fehlt oder ist zu kurz'); continue; }
      if (!normQuote(messages[op.message - 1]).includes(q)) { reject(raw, `Zitat steht nicht in Nachricht ${op.message}`); continue; }
    } else {
      if (!String(op.reason ?? '').trim()) { reject(raw, 'Schluss ohne Begründung'); continue; }
      if (!op.based_on?.length) { reject(raw, 'Schluss ohne Grundlage (based_on ist leer)'); continue; }
      const missing = op.based_on.filter((b) => !s.some((e) => e.id === b));
      if (missing.length) { reject(raw, `Grundlage nicht im Stand: ${missing.join(', ')}`); continue; }
    }
    const id = scalar ? op.field : entryId(op.field, value);
    const existing = s.find((e) => e.id === id);
    const tomb = s.find((e) => e.id === tombId(id));
    if (op.origin === 'inferred' && op.based_on.some((b) => reaches(s, b, id))) { reject(raw, 'Schluss stützt sich auf sich selbst'); continue; }
    if (op.op !== 'remove' && tomb && !canOverride({ ...tomb, origin: 'said' }, op, turn)) { reject(raw, `von ${FIRST} in Nachricht ${tomb.message} entfernt, Wiederaufnehmen braucht ein Zitat aus einer späteren Nachricht`); continue; }
    const entry = op.origin === 'said'
      ? { id, field: op.field, value: scalar && op.op === 'remove' ? null : value, origin: 'said', message: op.message, quote: op.quote, turn }
      : { id, field: op.field, value, origin: 'inferred', reason: op.reason, based_on: [...op.based_on], turn };
    if (op.op === 'remove') {
      if (!existing) { reject(raw, 'nicht im Stand'); continue; }
      if (!canOverride(existing, op, turn)) { reject(raw, `Vorgabe aus Nachricht ${existing.message}, Entfernen braucht ein Zitat aus einer späteren Nachricht`); continue; }
      const r = withoutCascade(s, [id]);
      s = r.state;
      autoRemoved.push(...r.auto);
      if (op.origin === 'said') s = [...s.filter((e) => e.id !== tombId(id)), { id: tombId(id), field: op.field, value: existing.value, origin: 'removed', message: op.message, quote: op.quote, turn }];
      applied.push(raw);
      continue;
    }
    if (existing && existing.value === value) {
      // same value again: an inferred entry may become said; a said entry keeps its origin
      if (existing.origin === 'said' && !(op.origin === 'said' && op.message > existing.message)) continue;
      s = s.map((e) => (e.id === id ? entry : e));
      applied.push(raw);
      continue;
    }
    if (existing) { // a single value with a different value
      if (!canOverride(existing, op, turn)) { reject(raw, `Vorgabe aus Nachricht ${existing.message}, Ändern braucht ein Zitat aus einer späteren Nachricht`); continue; }
      const r = withoutCascade(s, [id]);
      const lost = entry.origin === 'inferred' ? entry.based_on.filter((b) => !r.state.some((e) => e.id === b)) : [];
      if (lost.length) { reject(raw, `Grundlage fällt mit der Änderung weg: ${lost.join(', ')}`); continue; }
      s = r.state;
      autoRemoved.push(...r.auto);
    }
    s = s.filter((e) => e !== tomb); // the value is back by a later message
    s.push(entry);
    applied.push(raw);
  }
  return { state: s, applied, rejected, autoRemoved };
}

const said = (state, field) => state.filter((e) => e.origin === 'said' && e.field === field);
const cite = (e) => `Nachricht ${e.message}: „${e.quote}“`;

// Condition E: the proposal against Nele's stated constraints in the state. No calendar check.
// Participants are a set: everyone stated must be there, nobody outside the state (the organizer
// always counts as in the state).
export function checkProposal(p, state) {
  const out = [];
  const end = toHHMM(toMin(p.start) + p.duration_min);
  for (const e of said(state, 'excluded_days')) if (p.day === e.value) out.push(`${dayOf(p.day).name} ist ausgeschlossen (${cite(e)})`);
  const req = said(state, 'required_days');
  if (req.length && !req.some((e) => e.value === p.day)) out.push(`Es soll ${req.map((e) => dayOf(e.value).name).join(' oder ')} sein (${req.map(cite).join('; ')})`);
  for (const e of said(state, 'earliest_start')) if (e.value && p.start < e.value) out.push(`Beginn ${p.start} liegt vor ${e.value} (${cite(e)})`);
  for (const e of said(state, 'latest_end')) if (e.value && end > e.value) out.push(`Ende ${end} liegt nach ${e.value} (${cite(e)})`);
  for (const e of said(state, 'duration_min')) if (e.value && p.duration_min !== e.value) out.push(`Dauer ${p.duration_min} statt ${e.value} Minuten (${cite(e)})`);
  for (const e of said(state, 'title')) if (e.value && normQuote(p.title) !== normQuote(e.value)) out.push(`Titel „${p.title}“ statt „${e.value}“ (${cite(e)})`);
  const missing = said(state, 'participants').filter((e) => !p.participants.includes(e.value));
  if (missing.length) out.push(`Es fehlt: ${missing.map((e) => e.value).join(', ')} (${missing.map(cite).join('; ')})`);
  const people = state.filter((e) => e.field === 'participants' && e.origin !== 'removed').map((e) => e.value);
  const inState = new Set([ORGANIZER, ...people]);
  const extra = people.length ? p.participants.filter((n) => !inState.has(n)) : [];
  if (extra.length) out.push(`Nicht im Stand: ${extra.join(', ')}`);
  return out;
}

// The state in the shape of the v1 draft, so the unchanged draft check can grade it.
// Said and inferred entries both count: it is what the app holds for this appointment.
// The organizer is added, because the prompt says she need not be in the state.
export function projectDraft(state) {
  const d = structuredClone(EMPTY_DRAFT);
  for (const e of state) {
    if (e.origin === 'removed') continue;
    if (LIST_FIELDS.includes(e.field)) d[e.field].push(e.value);
    else d[e.field] = e.value;
  }
  if (d.participants.length && !d.participants.includes(ORGANIZER)) d.participants.unshift(ORGANIZER);
  return d;
}

export function renderState(state) {
  const pick = (e) => (e.origin === 'said'
    ? { id: e.id, field: e.field, value: e.value, message: e.message, quote: e.quote }
    : { id: e.id, field: e.field, value: e.value, reason: e.reason, based_on: e.based_on });
  return JSON.stringify({ said: state.filter((e) => e.origin === 'said').map(pick), inferred: state.filter((e) => e.origin === 'inferred').map(pick) }, null, 2);
}

// Same transcript as condition A, with Nele's messages numbered so they can be cited.
function transcript(history) {
  let n = 0;
  return history.map((h) => (h.role === 'user' ? `Nele [${++n}]: ${h.text}` : `Assistent: ${h.text}${h.proposal ? `\n${proposalCard(h.proposal)}` : ''}`)).join('\n\n');
}

export function stateUserContent({ history, state, rejected = [], autoRemoved = [], message, index }) {
  const parts = [history.length ? `Bisheriger Gesprächsverlauf:\n\n${transcript(history)}` : 'Bisheriger Gesprächsverlauf: noch keiner, das ist die erste Nachricht.'];
  parts.push(`Aktueller Stand (von der App geführt; said: von ${FIRST} gesagt, inferred: deine Schlüsse):\n${renderState(state)}`);
  const notes = [
    ...rejected.map((r) => `- abgelehnt: ${opLabel(r.op)}, Grund: ${r.reason}`),
    ...autoRemoved.map((e) => `- automatisch entfernt: Schluss ${e.id}, weil seine Grundlage weggefallen ist`),
  ];
  if (notes.length) parts.push(`Hinweise der App zu deiner letzten Antwort:\n${notes.join('\n')}`);
  parts.push(`Neue Nachricht von Nele [${index}]:\n${message}`);
  return parts.join('\n\n---\n\n');
}

export const retryNote = (violations) => `\n\n---\n\nDie App hat deinen Vorschlag nicht übernommen, weil er gegen ${FIRST}s Vorgaben im Stand verstößt:\n${violations.map((v) => `- ${v}`).join('\n')}\nDeine Änderungen am Stand aus dieser Antwort sind oben schon übernommen. In diesem zweiten Versuch nimmt die App keine weiteren Änderungen am Stand an. Schick deine Antwort bitte noch einmal, mit einem Vorschlag, der zu den Vorgaben passt.`;

const sumUsage = (list) => {
  const us = list.map((a) => a.usage).filter(Boolean);
  if (!us.length) return null;
  return Object.fromEntries(['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'].map((k) => [k, us.reduce((s, u) => s + (u[k] ?? 0), 0)]));
};

// The answer must match the schema except inside `operations`: a malformed operation is rejected
// on its own (with a notice), like any other invalid operation, instead of voiding the answer.
export function validateAnswer(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return ['$: kein Objekt'];
  if (!Array.isArray(parsed.operations)) return [...validate({ ...parsed, operations: [] }, STATE_OUTPUT_SCHEMA).filter((e) => !e.startsWith('$.operations')), '$.operations: keine Liste'];
  return validate({ ...parsed, operations: [] }, STATE_OUTPUT_SCHEMA);
}

// Plays one scripted conversation in condition D or E.
// A model's own `proposal: null` keeps the old card, as in A–C. In E a proposal that fails
// the check twice (or a retry with null or invalid output) withdraws the card. The retry is
// checked against the state after the first attempt; its operations are not applied.
export async function runStateConversation({ scenario, condition, call, onTurn = () => {} }) {
  const messages = scenario.turns.map((t) => t.user);
  const history = [];
  const turns = [];
  let state = [];
  let current = null;
  let notes = { rejected: [], autoRemoved: [] };
  for (const [i, message] of messages.entries()) {
    const seen = messages.slice(0, i + 1);
    const attempts = [];
    const ask = async (extra = '') => {
      const user = stateUserContent({ history, state, ...notes, message, index: i + 1 }) + extra;
      const { parsed, ...meta } = await call({ system: SYSTEM_PROMPT_STATE, user, schema: STATE_OUTPUT_SCHEMA });
      const errors = validateAnswer(parsed);
      attempts.push({ user, parsed, errors, ...meta });
      return errors.length ? null : parsed;
    };
    const ops = { applied: [], rejected: [], autoRemoved: [] };
    const apply = (out) => {
      const r = applyOperations(state, out.operations, { messages: seen, turn: i });
      state = r.state;
      ops.applied.push(...r.applied);
      ops.rejected.push(...r.rejected);
      ops.autoRemoved.push(...r.autoRemoved);
      return r;
    };
    let reply = null;
    let proposal = null;
    let check = null;
    const out = await ask();
    if (out) {
      const r = apply(out);
      reply = out.reply;
      proposal = out.proposal;
      if (condition === 'E' && proposal) {
        const violations = checkProposal(proposal, state);
        if (violations.length) {
          notes = { rejected: r.rejected, autoRemoved: r.autoRemoved };
          const out2 = await ask(retryNote(violations));
          if (out2) reply = out2.reply;
          const again = !out2 ? ['ungültige Ausgabe'] : !out2.proposal ? ['kein Vorschlag'] : checkProposal(out2.proposal, state);
          check = { violations, rejected_proposal: proposal, retry_valid: again.length === 0, retry_violations: again, retry_invalid_output: !out2, retry_ops_ignored: out2?.operations?.length ?? 0 };
          proposal = again.length ? null : out2.proposal;
          current = proposal; // withdrawn on a second failure
        }
      }
      if (proposal) current = proposal;
    }
    notes = { rejected: ops.rejected, autoRemoved: ops.autoRemoved };
    const first = attempts[0];
    const turn = {
      ...first, i, message, reply, proposal, current, draft: out ? projectDraft(state) : null, // invalid output: no draft, as in A–C
      state: structuredClone(state), applied_ops: ops.applied, rejected_ops: ops.rejected, auto_removed: ops.autoRemoved, proposal_check: check,
      attempts: attempts.slice(1),
      usage: sumUsage(attempts), cost_usd: attempts.reduce((s, a) => s + (a.cost_usd ?? 0), 0), duration_ms: attempts.reduce((s, a) => s + (a.duration_ms ?? 0), 0),
      tainted: attempts.some((a) => a.tainted),
    };
    turns.push(turn);
    onTurn(turn);
    history.push({ role: 'user', text: message }, { role: 'assistant', text: reply ?? '(keine gültige Antwort)', proposal });
  }
  return turns;
}
