// Prompt version v1. The system prompt and the output schema are identical for every condition;
// only the user content differs (see `userContent`). A test checks this.
import { DAYS, DAY_IDS, NAMES, PEOPLE, BUSY, WORK_START, WORK_END, ORGANIZER, dayOf } from './calendar.mjs';

export const PROMPT_VERSION = 'v1';

export const CONDITIONS = [
  { id: 'A', label: 'Voller Verlauf', short: 'Verlauf' },
  { id: 'B', label: 'Entwurf + letzte Nachricht', short: 'Entwurf' },
  { id: 'C', label: 'Verlauf + Entwurf', short: 'Verlauf+Entwurf' },
];

function calendarText() {
  const lines = [];
  for (const d of DAYS) {
    lines.push(`${d.name}, ${d.date}:`);
    const busy = PEOPLE.flatMap((p) => (BUSY[p.name]?.[d.id] ?? []).map(([s, e, label]) => `  - ${p.name}: ${s}–${e} (${label})`));
    lines.push(...(busy.length ? busy : ['  - niemand belegt']));
  }
  return lines.join('\n');
}

export const SYSTEM_PROMPT = `Du bist der Terminassistent im Kalender von ${ORGANIZER}. Du schlägst Termine vor. Einladungen verschickt die App erst, wenn ${ORGANIZER.split(' ')[0]} den Vorschlag freigibt, das ist nicht deine Aufgabe.

Planungsrahmen: Für dieses Gespräch ist heute Mittwoch, der 13.01.2027. „Nächste Woche“ ist die Woche von Montag, 18.01.2027, bis Freitag, 22.01.2027. Termine liegen montags bis freitags zwischen ${WORK_START} und ${WORK_END} Uhr und beginnen zur vollen Viertelstunde.

Personen:
${PEOPLE.map((p) => `- ${p.name}: ${p.role}, ${p.org}${p.group === 'Release-Team' ? ', Release-Team' : ''}`).join('\n')}
„Release-Team“ heißt: ${PEOPLE.filter((p) => p.group === 'Release-Team').map((p) => p.name).join(', ')}. „Die Externen“ oder „Kestrel“ heißt: ${PEOPLE.filter((p) => p.group === 'Kestrel').map((p) => p.name).join(', ')}.

Belegte Zeiten nächste Woche (alles andere zwischen ${WORK_START} und ${WORK_END} Uhr ist frei):
${calendarText()}

Regeln:
- Ein Vorschlag ist ein konkreter Termin mit Titel, Tag, Beginn, Dauer und allen Teilnehmenden. ${ORGANIZER} nimmt immer teil und steht in der Liste. Alle Teilnehmenden müssen in der ganzen Zeit frei sein.
- Mach in jeder Antwort einen vollständigen, aktuellen Vorschlag, sobald das möglich ist. Frag nur nach, wenn ohne Antwort kein sinnvoller Vorschlag möglich ist.
- Wenn ${ORGANIZER.split(' ')[0]} etwas ändert, gilt die neuere Aussage.
- Antworte kurz und freundlich auf Deutsch und nenne den Vorschlag in deiner Antwort.

Ausgabe als JSON:
- reply: deine Antwort an ${ORGANIZER.split(' ')[0]}.
- proposal: der aktuelle Vorschlag, oder null, wenn gerade keiner möglich ist.
- draft: der Entwurf des Termins, also alles, was nach dieser Nachricht für den Termin gilt: Titel, Dauer, Teilnehmende, ausgeschlossene Tage, Tage, die es sein sollen, früheste Startzeit, späteste Endzeit, sonstige Hinweise und offene Fragen. Felder ohne Vorgabe sind null oder leer.`;

const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });
const DAY = { type: 'string', enum: DAY_IDS };
const TIME = { type: 'string', pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' };
const PERSONS = { type: 'array', items: { type: 'string', enum: NAMES } };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

export const PROPOSAL_SCHEMA = object({ title: { type: 'string' }, day: DAY, start: TIME, duration_min: { type: 'integer' }, participants: PERSONS });
export const DRAFT_SCHEMA = object({
  title: nullable({ type: 'string' }),
  duration_min: nullable({ type: 'integer' }),
  participants: PERSONS,
  excluded_days: { type: 'array', items: DAY },
  required_days: { type: 'array', items: DAY },
  earliest_start: nullable(TIME),
  latest_end: nullable(TIME),
  notes: { type: 'array', items: { type: 'string' } },
  open_questions: { type: 'array', items: { type: 'string' } },
});
export const OUTPUT_SCHEMA = object({ reply: { type: 'string' }, proposal: nullable(PROPOSAL_SCHEMA), draft: DRAFT_SCHEMA });

export const EMPTY_DRAFT = { title: null, duration_min: null, participants: [], excluded_days: [], required_days: [], earliest_start: null, latest_end: null, notes: [], open_questions: [] };

// Strict check at the trust boundary. The app stores what passes and changes nothing.
export function validate(value, schema = OUTPUT_SCHEMA, path = '$') {
  if (schema.anyOf) {
    const errs = schema.anyOf.map((s) => validate(value, s, path));
    return errs.some((e) => e.length === 0) ? [] : errs[0];
  }
  if (schema.type === 'null') return value === null ? [] : [`${path}: nicht null`];
  if (schema.type === 'string') {
    if (typeof value !== 'string') return [`${path}: kein Text`];
    if (schema.enum && !schema.enum.includes(value)) return [`${path}: „${value}“ unbekannt`];
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) return [`${path}: „${value}“ hat falsches Format`];
    return [];
  }
  if (schema.type === 'integer') return Number.isInteger(value) && value > 0 && value <= 600 ? [] : [`${path}: keine gültige Zahl`];
  if (schema.type === 'array') return Array.isArray(value) ? value.flatMap((v, i) => validate(v, schema.items, `${path}[${i}]`)) : [`${path}: keine Liste`];
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [`${path}: kein Objekt`];
    const unknown = Object.keys(value).filter((k) => !(k in schema.properties)).map((k) => `${path}.${k}: unbekannt`);
    return [...unknown, ...Object.entries(schema.properties).flatMap(([k, s]) => (k in value ? validate(value[k], s, `${path}.${k}`) : [`${path}.${k}: fehlt`]))];
  }
  throw new Error(`schema type ${schema.type}`);
}

const endOf = (p) => {
  const [h, m] = p.start.split(':').map(Number);
  const e = h * 60 + m + p.duration_min;
  return `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`;
};

// What the chat UI shows under an assistant message, so it is part of the visible history in A and C.
export function proposalCard(p) {
  if (!p) return '[Kein Vorschlag]';
  const d = dayOf(p.day);
  return `[Vorschlag: „${p.title}“, ${d.name}, ${d.date}, ${p.start}–${endOf(p)} (${p.duration_min} Minuten), Teilnehmende: ${p.participants.join(', ')}]`;
}

function transcript(history) {
  return history.map((h) => (h.role === 'user' ? `Nele: ${h.text}` : `Assistent: ${h.text}${h.proposal ? `\n${proposalCard(h.proposal)}` : ''}`)).join('\n\n');
}

// The user content per condition. `history` holds earlier turns only (user and assistant),
// `draft` is the draft the model wrote last turn, `current` the latest proposal the app stored.
export function userContent({ condition, history, draft, current, message }) {
  const parts = [];
  if (condition === 'A' || condition === 'C') {
    parts.push(history.length ? `Bisheriger Gesprächsverlauf:\n\n${transcript(history)}` : 'Bisheriger Gesprächsverlauf: noch keiner, das ist die erste Nachricht.');
  }
  if (condition === 'B' || condition === 'C') {
    parts.push(`Aktueller Entwurf (von dir in der letzten Antwort geschrieben, von der App gespeichert):\n${JSON.stringify(draft ?? EMPTY_DRAFT, null, 2)}`);
    parts.push(`Aktueller Vorschlag (zuletzt von dir gemacht):\n${current ? proposalCard(current) : 'noch keiner'}`);
  }
  parts.push(`Neue Nachricht von Nele:\n${message}`);
  return parts.join('\n\n---\n\n');
}
