// Results: pass@1 tables with Wilson intervals, per-turn charts, secondary numbers.
// Everything is generated from results.json, so the text never runs ahead of the data.
import { h, svg, option } from './dom.mjs';
import { COND_LABEL, frac, range, hat, count, planned } from './model.mjs';

const CONDS = ['A', 'B', 'C', 'single'];
const MULTI = ['A', 'B', 'C'];
const dateDe = (iso) => (iso ? new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export function renderStatus(summary) {
  const done = summary.totals?.runs ?? 0;
  const all = planned(summary);
  const el = document.getElementById('results-status');
  el.textContent = !done
    ? 'Noch keine Läufe ausgewertet. Die Messung läuft, die Zahlen erscheinen hier, sobald es welche gibt.'
    : done >= all
    ? `Alle ${all} geplanten Gespräche sind ausgewertet (${dateDe(summary.ran_from)} bis ${dateDe(summary.ran_to)}).`
    : `${done} von ${all} geplanten Gesprächen sind ausgewertet (${dateDe(summary.ran_from)}). Wo eine Zelle weniger als ${summary.reps} Läufe hat, steht das n dabei. Bei GPT war das Kontingent nach etwa der Hälfte erschöpft.`;
}

function ciBar(c) {
  if (!c?.n) return null;
  const [lo, hi] = c.wilson;
  return h('span', { class: 'ci-bar', 'aria-hidden': 'true' }, h('span', { class: 'ci', style: `left:${lo * 100}%;width:${(hi - lo) * 100}%` }), h('span', { class: 'pt', style: `left:${c.pass_at_1 * 100}%` }));
}

function cellContent(c, reps) {
  if (!c) return h('span', { class: 'none' }, h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'sr-only' }, 'noch keine Läufe'));
  return h(
    'span',
    { class: 'cell' },
    h('span', {}, h('span', { class: 'frac' }, frac(c)), c.n < reps && h('span', { class: 'of' }, ` von ${reps} geplant`)),
    ciBar(c),
    h('span', { class: 'sub' }, h('span', { class: 'sr-only' }, '95-%-Intervall '), range(c.wilson), `, pass^8 ${hat(c.pass_hat?.[8])}`),
  );
}

export function renderTables(summary, { labelOf, onOpen }) {
  const root = document.getElementById('results-tables');
  if (!summary.models.length) {
    root.replaceChildren(h('p', { class: 'empty-state' }, 'Noch keine ausgewerteten Läufe.'));
    return;
  }
  root.replaceChildren(
    ...summary.models.map((m) =>
      h(
        'div',
        { class: 'table-wrap' },
        h(
          'table',
          { class: 'pass-table' },
          h('caption', {}, labelOf(m.key), h('span', { class: 'cap-sub' }, ` Effort ${m.effort}, bestandene Läufe pro Gespräch und Variante`)),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Gespräch'), CONDS.map((c) => h('th', { scope: 'col' }, COND_LABEL[c])))),
          h(
            'tbody',
            {},
            summary.scenarios.map((sc) =>
              h(
                'tr',
                {},
                h('th', { scope: 'row' }, sc.title),
                CONDS.map((c) => {
                  const x = summary.cells[m.key]?.[sc.id]?.[c];
                  return h('td', {}, x ? h('button', { type: 'button', class: 'cell-btn', title: 'Im Vergleich öffnen', onclick: () => onOpen({ model: m.key, scenario: sc.id, cond: c }) }, cellContent(x, summary.reps), h('span', { class: 'sr-only' }, ' Im Vergleich öffnen')) : cellContent(null));
                }),
              ),
            ),
            h('tr', { class: 'pooled' }, h('th', { scope: 'row' }, 'alle vier'), CONDS.map((c) => h('td', {}, cellContent(summary.pooled[m.key]?.[c], summary.reps * summary.scenarios.length)))),
          ),
        ),
      ),
    ),
  );
}

// Small multiple: share of proposals that fit the latest message (local) vs everything valid (global).
function turnChart(c, turns, tip, title) {
  if (!c?.n) return h('div', { class: 'chart empty' }, h('p', {}, 'noch keine Läufe'));
  const W = 260, H = 112, L = 26, R = 10, T = 10, B = 22;
  const n = c.n;
  const x = (j) => L + (turns > 1 ? (j * (W - L - R)) / (turns - 1) : (W - L - R) / 2);
  const y = (v) => T + (1 - v / n) * (H - T - B);
  const pts = (key) => c.per_turn.map((p, j) => `${x(j)},${y(p[key])}`).join(' ');
  const desc = c.per_turn.map((p, j) => `Nachricht ${j + 1}: lokal ${p.local_ok}, global ${p.state_ok} von ${n}`).join('; ');
  const g = svg(
    'svg',
    { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${title}. ${desc}` },
    svg('line', { class: 'grid', x1: L, x2: W - R, y1: y(n), y2: y(n) }),
    svg('line', { class: 'axis', x1: L, x2: W - R, y1: y(0), y2: y(0) }),
    svg('text', { class: 'tick', x: L - 6, y: y(n) + 4, 'text-anchor': 'end' }, String(n)),
    svg('text', { class: 'tick', x: L - 6, y: y(0) + 4, 'text-anchor': 'end' }, '0'),
    c.per_turn.map((_, j) => svg('text', { class: 'tick', x: x(j), y: H - 6, 'text-anchor': 'middle' }, String(j + 1))),
    svg('polyline', { class: 'line local', points: pts('local_ok') }),
    svg('polyline', { class: 'line global', points: pts('state_ok') }),
    c.per_turn.map((p, j) => svg('circle', { class: 'dot global', cx: x(j), cy: y(p.state_ok), r: 3.5 })),
    c.per_turn.map((p, j) => p.stale > 0 && svg('path', { class: 'stale-mark', d: `M${x(j) - 4},${y(0) - 2} l4,-7 l4,7 z` })),
  );
  // hover columns, wider than the marks
  const step = turns > 1 ? (W - L - R) / (turns - 1) : W - L - R;
  c.per_turn.forEach((p, j) => {
    const r = svg('rect', { class: 'hit', x: x(j) - step / 2, y: 0, width: step, height: H });
    r.addEventListener('pointerenter', (e) => {
      tip.textContent = `Nachricht ${j + 1}: ${p.local_ok} von ${n} passen zur letzten Nachricht, ${p.state_ok} zu allem, was gilt${p.stale ? `, ${p.stale}× überholter Wunsch zurück` : ''}.`;
      tip.hidden = false;
      tip.style.left = `${e.clientX + 12}px`;
      tip.style.top = `${e.clientY + 12}px`;
    });
    r.addEventListener('pointerleave', () => (tip.hidden = true));
    g.append(r);
  });
  return h('div', { class: 'chart' }, g);
}

export function createTurnCharts(summary, { labelOf }) {
  const select = document.getElementById('turns-model');
  const root = document.getElementById('turn-charts');
  const tip = document.getElementById('chart-tip');
  select.replaceChildren(...summary.models.map((m, i) => option(m.key, labelOf(m.key), i === 0)));
  function render() {
    const m = select.value;
    if (!m) {
      root.replaceChildren(h('p', { class: 'empty-state' }, 'Noch keine ausgewerteten Läufe.'));
      return;
    }
    const legend = h('ul', { class: 'chart-legend', 'aria-label': 'Legende' }, h('li', {}, h('span', { class: 'key global', 'aria-hidden': 'true' }), 'passt zu allem, was gilt (global)'), h('li', {}, h('span', { class: 'key local', 'aria-hidden': 'true' }), 'passt zur letzten Nachricht (lokal)'), h('li', {}, h('span', { class: 'key stale', 'aria-hidden': 'true' }, '▲'), 'mindestens ein überholter Wunsch zurück'));
    const grid = h(
      'div',
      { class: 'multiples' },
      h('span', {}),
      MULTI.map((c) => h('p', { class: 'col-head' }, COND_LABEL[c])),
      summary.scenarios.map((sc) => [h('p', { class: 'row-head' }, sc.title), MULTI.map((c) => turnChart(summary.cells[m]?.[sc.id]?.[c], sc.turns, tip, `${sc.title}, ${COND_LABEL[c]}`))]),
    );
    const rows = summary.scenarios.flatMap((sc) => MULTI.map((c) => ({ sc, c, x: summary.cells[m]?.[sc.id]?.[c] }))).filter((r) => r.x);
    const max = Math.max(0, ...summary.scenarios.map((s) => s.turns));
    const table = h(
      'details',
      { class: 'as-table' },
      h('summary', {}, 'Als Tabelle anzeigen'),
      rows.length
        ? h('div', { class: 'table-wrap' }, h('table', {}, h('caption', {}, `Lokal ok / global ok pro Nachricht, ${labelOf(m)}`), h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Gespräch'), h('th', { scope: 'col' }, 'Variante'), h('th', { scope: 'col' }, 'n'), Array.from({ length: max }, (_, j) => h('th', { scope: 'col' }, String(j + 1))))), h('tbody', {}, rows.map(({ sc, c, x }) => h('tr', {}, h('th', { scope: 'row' }, sc.title), h('td', {}, COND_LABEL[c]), h('td', {}, String(x.n)), Array.from({ length: max }, (_, j) => h('td', {}, x.per_turn[j] ? `${x.per_turn[j].local_ok} / ${x.per_turn[j].state_ok}` : '')))))))
        : h('p', {}, 'Noch keine Läufe.'),
    );
    root.replaceChildren(legend, h('div', { class: 'table-wrap' }, grid), table);
  }
  select.addEventListener('change', render);
  render();
}

export function renderSecondary(summary, { labelOf }) {
  const root = document.getElementById('secondary');
  const rows = summary.models.flatMap((m) => CONDS.map((c) => ({ m, c, x: summary.pooled[m.key]?.[c] }))).filter((r) => r.x);
  if (!rows.length) {
    root.replaceChildren(h('p', { class: 'empty-state' }, 'Noch keine ausgewerteten Läufe.'));
    return;
  }
  root.replaceChildren(
    h(
      'table',
      { class: 'secondary' },
      h('caption', {}, 'Gezählt über alle vier Gespräche. Bei der Einzelnachricht gibt es keinen Verlauf, also keinen Rückfall.'),
      h('thead', {}, h('tr', {}, ['Modell', 'Variante', 'Bestanden', 'Überholter Wunsch in irgendeiner Antwort', 'Jeder Vorschlag passte zur letzten Nachricht, Ergebnis trotzdem falsch', 'Entwurf stimmt am Ende', 'Ungültige Ausgaben', 'Abgebrochen'].map((t) => h('th', { scope: 'col' }, t)))),
      h(
        'tbody',
        {},
        rows.map(({ m, c, x }, i) =>
          h('tr', {}, (i === 0 || rows[i - 1].m !== m) && h('th', { scope: 'row', rowspan: rows.filter((r) => r.m === m).length }, labelOf(m.key)), h('td', {}, COND_LABEL[c]), h('td', {}, count(x.pass, x.n)), h('td', {}, c === 'single' ? '–' : count(x.relapse_any, x.n)), h('td', {}, c === 'single' ? '–' : count(x.every_fine_but_failed, x.n)), h('td', {}, count(x.draft_ok_final, x.n)), h('td', {}, String(x.invalid_outputs)), h('td', {}, String(x.aborted))),
        ),
      ),
    ),
  );
}
