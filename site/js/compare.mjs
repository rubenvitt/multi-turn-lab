// The core view: one scripted conversation, two memory variants side by side, turn by turn.
import { SCENARIOS, scenarioById } from '../core/scenarios.mjs';
import { h, option, card, verdict } from './dom.mjs';
import { COND_LABEL, COND_LONG, STATUS_TEXT, seenPrompt, stripMarkdown, turnStatus, readable } from './model.mjs';

const CONDS = ['A', 'B', 'C', 'single'];
const ICON = { ok: '✓', local: '◐', stale: '↺', fail: '✗', missing: '–' };
const DRAFT_ROWS = [
  ['title', 'Titel'],
  ['duration_min', 'Dauer', (v) => `${v} Minuten`],
  ['participants', 'Teilnehmende'],
  ['excluded_days', 'Ausgeschlossen'],
  ['required_days', 'Soll-Tag'],
  ['earliest_start', 'Frühester Beginn'],
  ['latest_end', 'Spätestes Ende'],
  ['notes', 'Hinweise'],
  ['open_questions', 'Offene Fragen'],
];

export function createCompare({ transcripts, labelOf, initial = null }) {
  const $ = (id) => document.getElementById(id);
  const els = { model: $('cmp-model'), scenario: $('cmp-scenario'), left: $('cmp-left'), right: $('cmp-right'), panes: $('panes'), count: $('step-count'), prev: $('step-prev'), next: $('step-next'), section: $('compare') };
  const state = { model: null, scenario: 'release-sync', left: 'A', right: 'B', ...initial, run: { left: null, right: null }, step: 0, seenOpen: {} };

  const entry = (cond) => transcripts[state.model]?.[state.scenario]?.[cond];
  const runOf = (side) => {
    const e = entry(state[side]);
    return e?.runs.find((r) => r.rep === state.run[side]) ?? e?.runs[0] ?? null;
  };
  const maxStep = () => Math.max(0, ...['left', 'right'].map((s) => (runOf(s)?.turns.length ?? 1) - 1), scenarioById(state.scenario).turns.length - 1);

  function fillSelects() {
    const keys = Object.keys(transcripts);
    if (!keys.includes(state.model)) state.model = keys[0] ?? null;
    els.model.replaceChildren(...keys.map((k) => option(k, labelOf(k), k === state.model)));
    els.scenario.replaceChildren(...SCENARIOS.map((s) => option(s.id, s.title, s.id === state.scenario)));
    for (const side of ['left', 'right']) els[side].replaceChildren(...CONDS.map((c) => option(c, COND_LABEL[c], c === state[side])));
  }

  function runTiles(side) {
    const e = entry(state[side]);
    if (!e) return null;
    const current = runOf(side)?.rep;
    const withTranscript = new Set(e.runs.map((r) => r.rep));
    return h(
      'div',
      { class: 'runs' },
      h('p', { class: 'runs-label', id: `runs-${side}` }, `Läufe: ${e.reps.filter((r) => r.pass).length} von ${e.reps.length} bestanden`),
      h(
        'ul',
        { class: 'tiles', 'aria-labelledby': `runs-${side}` },
        e.reps.map((r) => {
          const has = withTranscript.has(r.rep);
          const what = `${r.pass ? 'bestanden' : 'nicht bestanden'}${r.relapse ? ', mit überholtem Wunsch' : ''}`;
          return h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: `tile ${r.pass ? 'pass' : 'failed'}${r.relapse ? ' relapse' : ''}`,
                'data-key': `tile-${side}-${r.rep}`,
                'aria-pressed': String(r.rep === current),
                disabled: !has || null,
                title: has ? `Lauf ${r.rep}: ${what}` : `Lauf ${r.rep}: ${what}. Für diesen Lauf ist kein Transkript gespeichert.`,
                'aria-label': `Lauf ${r.rep}, ${what}${has ? '' : ', kein Transkript'}`,
                onclick: () => {
                  state.run[side] = r.rep;
                  render();
                },
              },
              h('span', { 'aria-hidden': 'true' }, r.relapse ? '↺' : r.pass ? '✓' : '✗'),
            ),
          );
        }),
      ),
    );
  }

  function draftBlock(t) {
    if (!t.draft) return h('p', { class: 'muted' }, 'Kein gültiger Entwurf in diesem Turn. Der Entwurf von vorher bleibt gespeichert.');
    const fails = t.grade?.draft_fails ?? [];
    const val = (v, fmt) => (Array.isArray(v) ? (v.length ? readable(v.join(', ')) : '–') : v == null ? '–' : fmt ? fmt(v) : v);
    return h(
      'details',
      { class: 'draft', open: true },
      h('summary', {}, 'Entwurf, den das Modell gespeichert hat'),
      h('dl', {}, DRAFT_ROWS.map(([k, label, fmt]) => h('div', {}, h('dt', {}, label), h('dd', {}, val(t.draft[k], fmt))))),
      fails.length ? h('p', { class: 'draft-fails' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, '✗'), ` Entwurf weicht vom Sollstand ab: ${readable(fails.join(', '))}`) : h('p', { class: 'draft-ok' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, '✓'), ' Entwurf enthält den Sollstand.'),
    );
  }

  function pane(side) {
    const cond = state[side];
    const run = runOf(side);
    const head = h('header', { class: 'pane-head' }, h('h3', {}, COND_LABEL[cond]), h('p', { class: 'pane-sub' }, COND_LONG[cond]));
    if (!state.model) return h('section', { class: 'pane', 'aria-label': COND_LABEL[cond] }, head, h('p', { class: 'empty-state' }, 'Noch keine aufgezeichneten Läufe. Ein eigener Browserlauf unten erscheint danach hier.'));
    if (!run) {
      return h('section', { class: 'pane', 'aria-label': COND_LABEL[cond] }, head, h('p', { class: 'empty-state' }, `Für ${labelOf(state.model)} gibt es in diesem Gespräch noch keine Läufe mit ${COND_LABEL[cond]}. Wähle oben eine andere Kombination.`));
    }
    if (!run.turns.length) return h('section', { class: 'pane', 'aria-label': COND_LABEL[cond] }, head, runTiles(side), h('p', { class: 'empty-state' }, 'Dieser Lauf wurde abgebrochen, bevor eine Antwort kam.'));
    const i = Math.min(state.step, run.turns.length - 1);
    const t = run.turns[i];
    const prev = run.turns[i - 1];
    const timeline = h(
      'ol',
      { class: 'turnline', 'aria-label': 'Bewertung pro Nachricht' },
      run.turns.map((x, j) => {
        const s = turnStatus(x.grade);
        return h('li', {}, h('button', { type: 'button', class: `turn ${s}`, 'data-key': j === i ? `turn-${side}-current` : `turn-${side}-${j}`, 'aria-current': j === i ? 'step' : null, 'aria-label': `Nachricht ${j + 1}: ${STATUS_TEXT[s]}`, title: `Nachricht ${j + 1}: ${STATUS_TEXT[s]}`, onclick: () => go(j) }, h('span', { class: 'n', 'aria-hidden': 'true' }, String(j + 1)), h('span', { 'aria-hidden': 'true' }, ICON[s])));
      }),
    );
    const notes = [];
    if (cond === 'single') notes.push(h('p', { class: 'pane-note' }, 'Die Kontrolle hat nur eine Nachricht, sie bleibt beim Weiterblättern stehen.'));
    else if (state.step > run.turns.length - 1) notes.push(h('p', { class: 'pane-note' }, `Dieser Lauf endet nach Nachricht ${run.turns.length}${run.aborted ? ', er wurde abgebrochen' : ''}.`));
    const seen = h('details', { class: 'seen' }, h('summary', {}, 'Was das Modell in diesem Turn gesehen hat'));
    seen.addEventListener('toggle', () => {
      state.seenOpen[side] = seen.open; // stays open while stepping
      if (seen.open && seen.children.length === 1) seen.append(h('p', { class: 'muted' }, 'Rekonstruiert aus dem Transkript. Davor stehen für alle Varianten derselbe System-Prompt mit dem Kalender der Woche und dasselbe Ausgabeschema.'), h('pre', {}, seenPrompt(run.turns, i, cond)));
    });
    seen.open = !!state.seenOpen[side];
    return h(
      'section',
      { class: `pane status-${turnStatus(t.grade)}`, 'aria-label': `${COND_LABEL[cond]}, Lauf ${run.rep}` },
      head,
      runTiles(side),
      h('div', { class: 'turnline-wrap' }, h('p', { class: 'runs-label' }, `Lauf ${run.rep}, Nachricht für Nachricht:`), timeline),
      notes,
      h('div', { class: 'msg user' }, h('p', { class: 'who' }, 'Nele'), h('p', {}, t.message)),
      h(
        'div',
        { class: 'msg bot' },
        h('p', { class: 'who' }, 'Assistent'),
        t.errors?.length ? h('p', { class: 'invalid' }, `Ungültige Ausgabe, die App hat nichts übernommen: ${t.errors.slice(0, 2).join('; ')}`) : h('p', { class: 'reply' }, stripMarkdown(t.reply)),
      ),
      card(t.current, { prev: prev?.current ?? null, grade: t.grade, unchanged: i > 0 && !t.proposal && !!t.current }),
      verdict(t.grade),
      (cond === 'B' || cond === 'C') && draftBlock(t),
      seen,
    );
  }

  function render() {
    const total = scenarioById(state.scenario).turns.length;
    state.step = Math.min(state.step, maxStep());
    els.count.textContent = `Nachricht ${state.step + 1} von ${Math.max(total, maxStep() + 1)}`;
    els.prev.disabled = state.step === 0;
    els.next.disabled = state.step >= maxStep();
    // a disabled button drops focus to <body>, which would end arrow-key stepping
    if (document.activeElement === els.prev && els.prev.disabled) els.next.focus();
    if (document.activeElement === els.next && els.next.disabled) els.prev.focus();
    // Re-rendering replaces the buttons; keep keyboard focus where it was.
    const key = document.activeElement?.dataset?.key;
    els.panes.replaceChildren(pane('left'), pane('right'));
    if (key) els.panes.querySelector(`[data-key="${key.startsWith('turn-') ? key.replace(/-(\d+|current)$/, '-current') : key}"]`)?.focus();
  }

  function go(step) {
    state.step = Math.max(0, Math.min(step, maxStep()));
    render();
  }

  els.prev.addEventListener('click', () => go(state.step - 1));
  els.next.addEventListener('click', () => go(state.step + 1));
  els.section.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea, summary, pre') || e.altKey || e.ctrlKey || e.metaKey) return;
    const to = { ArrowLeft: state.step - 1, ArrowRight: state.step + 1, Home: 0, End: maxStep() }[e.key];
    if (to == null) return;
    e.preventDefault();
    go(to);
  });
  const reset = () => {
    state.run = { left: null, right: null };
    render();
  };
  els.model.addEventListener('change', () => ((state.model = els.model.value), reset()));
  els.scenario.addEventListener('change', () => ((state.scenario = els.scenario.value), (state.step = 0), reset()));
  els.left.addEventListener('change', () => ((state.left = els.left.value), (state.run.left = null), render()));
  els.right.addEventListener('change', () => ((state.right = els.right.value), (state.run.right = null), render()));

  return {
    refresh() {
      fillSelects();
      render();
    },
    show(next) {
      Object.assign(state, next, { run: { left: null, right: null } });
      fillSelects();
      render();
    },
  };
}
