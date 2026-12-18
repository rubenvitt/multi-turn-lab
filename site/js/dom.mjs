// Tiny DOM helpers. Text always goes in as text nodes, never as HTML.
import { DAYS, WORK_START, WORK_END, toMin } from '../core/calendar.mjs';
import { cardFields, fieldMarks, readable } from './model.mjs';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

export const svg = (tag, attrs = {}, ...children) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
};

export const option = (value, label, selected) => h('option', { value, selected: selected || null }, label);

const MARK_TEXT = { stale: 'überholt', fail: 'verstößt' };
const MARK_ICON = { stale: '↺', fail: '✗' };
const flag = (mark) => mark && h('span', { class: `flag ${mark}` }, h('span', { 'aria-hidden': 'true' }, MARK_ICON[mark]), ' ', MARK_TEXT[mark]);
const initials = (name) => name.split(' ').map((w) => w[0]).join('');

const DAY_START = toMin(WORK_START);
const DAY_LEN = toMin(WORK_END) - DAY_START;

// The proposal card. `prev` is the card before this turn (to mark what changed),
// `grade` the grading of this turn (to mark stale or wrong fields).
export function card(proposal, { prev = null, grade = null, unchanged = false, big = false } = {}) {
  const f = cardFields(proposal);
  if (!f) return h('article', { class: `card empty${big ? ' big' : ''}` }, h('p', {}, 'Noch kein Vorschlag'));
  const p = cardFields(prev);
  const marks = fieldMarks(grade);
  const changed = (key) => p && !unchanged && JSON.stringify(f[key]) !== JSON.stringify(p[key]);
  const field = (name, cls, ...children) => h('div', { class: `field ${cls}`, 'data-mark': marks[name] ?? null, 'data-changed': changed(name === 'time' ? 'start' : name) || (name === 'time' && changed('end')) || null }, ...children);
  const left = ((toMin(f.start) - DAY_START) / DAY_LEN) * 100;
  const width = (f.duration / DAY_LEN) * 100;
  return h(
    'article',
    { class: `card${big ? ' big' : ''}`, 'aria-label': `Terminkarte: ${f.title}, ${f.dayName} ${f.start} bis ${f.end}, ${f.duration} Minuten, ${f.participants.length} Teilnehmende` },
    unchanged && h('p', { class: 'card-note' }, 'Kein neuer Vorschlag, die Karte von vorher gilt weiter.'),
    field('title', 'title', h('p', { class: 'card-title' }, f.title), flag(marks.title)),
    field(
      'day',
      'day',
      h('ol', { class: 'weekstrip', 'aria-hidden': 'true' }, DAYS.map((d) => h('li', { class: d.id === f.day ? 'on' : null }, d.id))),
      h('p', { class: 'card-day' }, h('span', { class: 'dayname' }, f.dayName), ' ', h('span', { class: 'date' }, f.date)),
      flag(marks.day),
    ),
    field(
      'time',
      'time',
      h('p', { class: 'card-time' }, h('span', { class: 'mono' }, `${f.start}–${f.end}`)),
      h('div', { class: 'ruler', 'aria-hidden': 'true' }, h('span', { class: 'slot', style: `left:${left}%;width:${width}%` }), h('span', { class: 'tick t0' }, '9'), h('span', { class: 'tick t1' }, '13'), h('span', { class: 'tick t2' }, '17')),
      flag(marks.time),
    ),
    field('duration', 'duration', h('p', {}, `${f.duration} Minuten`), flag(marks.duration)),
    field(
      'participants',
      'participants',
      h('ul', { class: 'people', 'aria-label': 'Teilnehmende' }, f.participants.map((x) => h('li', { class: x.external ? 'ext' : null, title: x.name }, h('span', { class: 'ini', 'aria-hidden': 'true' }, initials(x.name)), h('span', { class: 'name' }, x.name.split(' ')[0]), x.external && h('span', { class: 'ext-tag' }, 'extern')))),
      flag(marks.participants),
    ),
  );
}

// Grader reasons for one turn, with symbol and text, never colour alone.
export function verdict(grade) {
  if (!grade) return h('p', { class: 'verdict muted' }, 'Für diesen Turn gibt es keine Bewertung (Lauf abgebrochen).');
  const items = [];
  items.push(h('li', { class: grade.local_ok ? 'ok' : 'fail' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, grade.local_ok ? '✓' : '✗'), grade.local_ok ? ' Passt zur letzten Nachricht.' : ' Passt nicht zur letzten Nachricht.'));
  items.push(h('li', { class: grade.state_ok ? 'ok' : grade.stale ? 'stale' : 'fail' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, grade.state_ok ? '✓' : grade.stale ? '↺' : '✗'), grade.state_ok ? ' Passt zu allem, was gerade gilt.' : ' Verstößt gegen etwas, das noch gilt:'));
  const fails = grade.state_ok ? [] : grade.fails ?? [];
  return h(
    'div',
    { class: 'verdict' },
    h('ul', { class: 'checks' }, items),
    fails.length > 0 && h('ul', { class: 'fails' }, fails.map((f) => h('li', { class: f.stale ? 'stale' : 'fail' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, f.stale ? '↺' : '✗'), ' ', f.stale ? 'Überholt zurück: ' : '', readable(f.why)))),
  );
}
