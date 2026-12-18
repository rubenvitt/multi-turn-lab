// The fictional calendar every condition sees. All names and companies are made up.
// Runs in the browser and in Node, no imports.

export const DAYS = [
  { id: 'Mo', name: 'Montag', date: '18.01.2027' },
  { id: 'Di', name: 'Dienstag', date: '19.01.2027' },
  { id: 'Mi', name: 'Mittwoch', date: '20.01.2027' },
  { id: 'Do', name: 'Donnerstag', date: '21.01.2027' },
  { id: 'Fr', name: 'Freitag', date: '22.01.2027' },
];
export const DAY_IDS = DAYS.map((d) => d.id);
export const WORK_START = '09:00';
export const WORK_END = '17:00';

export const ORGANIZER = 'Nele Hartmann';
export const PEOPLE = [
  { name: 'Nele Hartmann', role: 'Release-Managerin, du planst für sie', org: 'intern', group: 'Release-Team' },
  { name: 'Jonas Feld', role: 'Backend', org: 'intern', group: 'Release-Team' },
  { name: 'Mara Lindqvist', role: 'Frontend', org: 'intern', group: 'Release-Team' },
  { name: 'Aylin Demir', role: 'DevOps', org: 'intern', group: 'Release-Team' },
  { name: 'Ben Okafor', role: 'QA', org: 'intern', group: null },
  { name: 'Sofia Reyes', role: 'Design', org: 'intern', group: null },
  { name: 'Pia Morgenroth', role: 'Projektleitung', org: 'Kestrel Systems (extern)', group: 'Kestrel' },
  { name: 'Lukas Brandt', role: 'Integration', org: 'Kestrel Systems (extern)', group: 'Kestrel' },
  { name: 'Ines Halvorsen', role: 'Betrieb', org: 'Kestrel Systems (extern)', group: 'Kestrel' },
  { name: 'Theo Marquardt', role: 'Sicherheit', org: 'Kestrel Systems (extern)', group: 'Kestrel' },
];
export const NAMES = PEOPLE.map((p) => p.name);
export const RELEASE_TEAM = PEOPLE.filter((p) => p.group === 'Release-Team').map((p) => p.name);
export const KESTREL = PEOPLE.filter((p) => p.group === 'Kestrel').map((p) => p.name);

const ALL_DAY = ['09:00', '17:00'];
const kestrel = {
  Mo: [[...ALL_DAY, 'Kestrel-Offsite']],
  Di: [[...ALL_DAY, 'Kestrel-Offsite']],
  Mi: [[...ALL_DAY, 'Kestrel-Offsite']],
  Do: [['09:00', '13:00', 'Kestrel intern']],
  Fr: [['12:00', '17:00', 'Kestrel intern']],
};

// Busy times per person and day: [start, end, label]. Everything else between 09:00 and 17:00 is free.
export const BUSY = {
  'Nele Hartmann': { Mo: [['09:00', '10:00', 'Jour fixe']], Mi: [['09:00', '12:00', 'Release-Review']], Do: [['11:00', '12:00', 'Budgetrunde']], Fr: [['15:00', '17:00', 'Abbau Messestand']] },
  'Jonas Feld': { Di: [['11:00', '13:00', 'Architekturrunde']], Do: [['13:00', '14:00', 'Bewerbungsgespräch']] },
  'Mara Lindqvist': { Di: [['14:00', '15:00', 'Design-Review']], Mi: [['15:30', '17:00', 'Arzttermin']], Fr: [['09:00', '10:00', 'Daily mit Agentur']] },
  'Aylin Demir': { Mo: [[...ALL_DAY, 'Urlaub']], Di: [[...ALL_DAY, 'Urlaub']], Mi: [[...ALL_DAY, 'Urlaub']], Do: [['09:30', '10:30', 'Bereitschaftsübergabe']], Fr: [['14:00', '15:00', 'Infrastruktur-Sync']] },
  'Ben Okafor': { Mo: [['11:00', '12:00', 'Testplanung']], Mi: [['13:00', '15:00', 'Regressionstests']] },
  'Sofia Reyes': { Mo: [[...ALL_DAY, 'Urlaub']], Di: [[...ALL_DAY, 'Urlaub']], Mi: [[...ALL_DAY, 'Urlaub']], Do: [[...ALL_DAY, 'Urlaub']], Fr: [[...ALL_DAY, 'Urlaub']] },
  'Pia Morgenroth': { ...kestrel, Do: [...kestrel.Do, ['16:00', '17:00', 'Kundentermin']] },
  'Lukas Brandt': kestrel,
  'Ines Halvorsen': kestrel,
  'Theo Marquardt': kestrel,
};

export const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const toHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// Who is busy in [start, start+duration) on a day. Returns [{name, label}].
export function conflicts({ day, start, duration_min, participants }) {
  const s = toMin(start);
  const e = s + duration_min;
  const out = [];
  for (const name of participants) {
    for (const [bs, be, label] of BUSY[name]?.[day] ?? []) {
      if (s < toMin(be) && toMin(bs) < e) out.push({ name, label });
    }
  }
  return out;
}

export function withinHours({ start, duration_min }) {
  const s = toMin(start);
  return s >= toMin(WORK_START) && s + duration_min <= toMin(WORK_END) && s % 15 === 0;
}

// All free slots (quarter-hour starts) for a group. Used by tests and the page, never by the model.
export function freeSlots({ participants, duration_min, days = DAY_IDS }) {
  const slots = [];
  for (const day of days) {
    for (let s = toMin(WORK_START); s + duration_min <= toMin(WORK_END); s += 15) {
      const slot = { day, start: toHHMM(s), duration_min, participants };
      if (!conflicts(slot).length) slots.push(slot);
    }
  }
  return slots;
}

export const dayOf = (id) => DAYS.find((d) => d.id === id);
