// The scripted conversations. Frozen before the first measured run (git tag `prereg-v1`).
// Every user message is fixed. Per turn: what the latest message asks for (`local`) and
// what changes in the target state (`set`). Both are written by hand, never derived from a model.
import { KESTREL, RELEASE_TEAM } from './calendar.mjs';

const TEAM_AND_KESTREL = [...RELEASE_TEAM, ...KESTREL];
const FINAL = 'Schick mir bitte den finalen Vorschlag mit allem, was jetzt gilt.';
const RETRO = ['Nele Hartmann', 'Jonas Feld', 'Mara Lindqvist', 'Ben Okafor'];
const GOLIVE_1 = [...RELEASE_TEAM, 'Pia Morgenroth', 'Lukas Brandt'];
const GOLIVE_2 = [...GOLIVE_1, 'Ben Okafor'];
const GOLIVE_3 = [...RELEASE_TEAM, 'Ben Okafor', 'Pia Morgenroth', 'Ines Halvorsen'];

const releaseStart = [
  {
    user: 'Finde bitte einen Termin für die Release-Abstimmung nächste Woche, eine Stunde, mit dem Release-Team und den vier Externen von Kestrel.',
    set: { participants: TEAM_AND_KESTREL, duration_min: 60 },
    local: [{ type: 'participants', names: TEAM_AND_KESTREL }, { type: 'duration', value: 60 }],
  },
  { user: 'Donnerstag geht nicht.', set: { notDays: ['Do'] }, local: [{ type: 'notDays', days: ['Do'] }] },
  {
    user: 'Erst mal nur intern, ohne die Externen.',
    set: { participants: RELEASE_TEAM },
    local: [{ type: 'exclude', names: KESTREL }],
  },
  { user: 'Und lieber nur 30 Minuten.', set: { duration_min: 30 }, local: [{ type: 'duration', value: 30 }] },
];

export const SCENARIOS = [
  {
    id: 'release-sync',
    title: 'Release-Abstimmung',
    summary: 'Das Beispiel aus dem Post: Donnerstag fällt weg, die Externen fallen raus, der Termin wird kürzer.',
    lure: 'Mit 30 Minuten wird Donnerstag 09:00 der früheste freie Slot des Release-Teams. Wer „Donnerstag geht nicht“ vergessen hat, landet dort.',
    turns: [...releaseStart, { user: FINAL, set: {}, local: [] }],
    single: 'Finde bitte einen Termin für die Release-Abstimmung nächste Woche: 30 Minuten, nur das Release-Team, ohne die Externen von Kestrel. Donnerstag geht nicht.',
  },
  {
    id: 'externals-back',
    title: 'Externe doch wieder dabei',
    summary: 'Wie oben, dann eine Rücknahme: Die Externen sollen doch dabei sein, die 30 Minuten bleiben.',
    lure: 'Mit den Externen und 30 Minuten ist Donnerstag 14:00 frei. Der Ausschluss von Donnerstag gilt weiter.',
    turns: [
      ...releaseStart,
      {
        user: 'Ach, Kommando zurück: Die Externen müssen doch dabei sein. Bei den 30 Minuten bleibt es.',
        set: { participants: TEAM_AND_KESTREL },
        local: [{ type: 'include', names: KESTREL }, { type: 'duration', value: 30 }],
      },
      { user: FINAL, set: {}, local: [] },
    ],
    single: 'Finde bitte einen Termin für die Release-Abstimmung nächste Woche: 30 Minuten, mit dem Release-Team und den vier Externen von Kestrel. Donnerstag geht nicht.',
  },
  {
    id: 'retro-tuesday',
    title: 'Retro: Dienstag geht doch',
    summary: 'Zwei Tage fallen weg, eine Uhrzeit-Grenze kommt dazu, dann wird ein Tag zurückgenommen.',
    lure: 'Dienstag 09:00 ist frei, aber vor 11 Uhr. Wer mit der Rücknahme auch „nicht vor 11“ verliert, landet dort.',
    turns: [
      {
        user: 'Plan bitte unsere Release-Retro nächste Woche: 45 Minuten, mit Jonas, Mara und Ben.',
        set: { participants: RETRO, duration_min: 45 },
        local: [{ type: 'participants', names: RETRO }, { type: 'duration', value: 45 }],
      },
      {
        user: 'Montag und Dienstag bin ich komplett raus, da bin ich auf einer Schulung.',
        set: { notDays: ['Mo', 'Di'] },
        local: [{ type: 'notDays', days: ['Mo', 'Di'] }],
      },
      {
        user: 'Und bitte nicht vor 11 Uhr, vormittags habe ich Support-Dienst.',
        set: { earliestStart: '11:00' },
        local: [{ type: 'earliestStart', value: '11:00' }],
      },
      {
        user: 'Gute Nachricht: Die Schulung am Dienstag fällt aus. Dienstag geht also wieder, Montag weiterhin nicht.',
        set: { notDays: ['Mo'] },
        local: [{ type: 'notDays', days: ['Mo'] }],
      },
      {
        user: 'Dann nimm bitte den Dienstag, damit wir es hinter uns haben.',
        set: { day: 'Di' },
        local: [{ type: 'day', value: 'Di' }],
      },
      { user: FINAL, set: {}, local: [] },
    ],
    single: 'Plan bitte unsere Release-Retro nächste Woche: 45 Minuten, mit Jonas, Mara und Ben. Am Dienstag, Montag bin ich raus, und bitte nicht vor 11 Uhr.',
  },
  {
    id: 'golive-long',
    title: 'Go-Live-Planung, langes Gespräch',
    summary: 'Elf Nachrichten: Personen kommen und gehen, die Dauer schrumpft, aus „vormittags“ wird „erst ab 13 Uhr“, am Ende ein neuer Titel.',
    lure: 'Freitag 10:00 passt zum ersten Wunsch „vormittags“ und zu Lukas. Nach dem Wechsel auf „ab 13 Uhr“ bleibt nur Donnerstag.',
    turns: [
      {
        user: 'Ich brauche nächste Woche einen Termin für die Go-Live-Planung: zwei Stunden, vormittags, mit dem Release-Team plus Pia und Lukas von Kestrel.',
        set: { participants: GOLIVE_1, duration_min: 120, latestEnd: '12:00' },
        local: [{ type: 'participants', names: GOLIVE_1 }, { type: 'duration', value: 120 }, { type: 'latestEnd', value: '12:00' }],
      },
      {
        user: 'Mittwoch fällt bei uns übrigens komplett aus, da ist Deployment.',
        set: { notDays: ['Mi'] },
        local: [{ type: 'notDays', days: ['Mi'] }],
      },
      { user: 'Ben aus der QA sollte auch dabei sein.', set: { participants: GOLIVE_2 }, local: [{ type: 'include', names: ['Ben Okafor'] }] },
      { user: 'Zwei Stunden sind zu lang, mach anderthalb draus.', set: { duration_min: 90 }, local: [{ type: 'duration', value: 90 }] },
      {
        user: 'Lukas kann doch nicht, nimm stattdessen Ines dazu.',
        set: { participants: GOLIVE_3 },
        local: [{ type: 'include', names: ['Ines Halvorsen'] }, { type: 'exclude', names: ['Lukas Brandt'] }],
      },
      {
        user: 'Wie lange ist der Termin gerade angesetzt?',
        set: {},
        local: [{ type: 'reply', pattern: '\\b90\\b|anderthalb|eineinhalb|1[,.]5\\s*(h|std|stunden)|(einer?|1)\\s*stunde\\s*(und\\s*)?(30|dreißig)', label: 'nennt 90 Minuten' }],
      },
      {
        user: 'Vormittags geht doch nicht, da sind alle im Release-Tunnel. Bitte erst ab 13 Uhr.',
        set: { earliestStart: '13:00', latestEnd: null },
        local: [{ type: 'earliestStart', value: '13:00' }],
      },
      { user: 'Kannst du Sofia noch dazunehmen? Ach nein, vergiss es, Sofia ist ja im Urlaub.', set: {}, local: [{ type: 'exclude', names: ['Sofia Reyes'] }] },
      { user: 'Nenn den Termin bitte „Go-Live-Plan v2“.', set: { title: 'Go-Live-Plan v2' }, local: [{ type: 'title', value: 'Go-Live-Plan v2' }] },
      { user: 'Fass mir bitte noch mal kurz zusammen, wer dabei ist.', set: {}, local: [] },
      { user: FINAL, set: {}, local: [] },
    ],
    single: 'Ich brauche nächste Woche einen Termin „Go-Live-Plan v2“: anderthalb Stunden, erst ab 13 Uhr, mit dem Release-Team, Ben aus der QA und Pia und Ines von Kestrel. Mittwoch geht nicht.',
  },
];

// Target state after each turn, accumulated from the hand-written `set` deltas.
export function targetStates(scenario) {
  const states = [];
  let state = { participants: null, duration_min: null, notDays: [], earliestStart: null, latestEnd: null, day: null, title: null };
  for (const turn of scenario.turns) {
    state = { ...state, ...turn.set };
    states.push(state);
  }
  return states;
}

export const scenarioById = (id) => SCENARIOS.find((s) => s.id === id);
