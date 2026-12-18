// Entry point: loads the measured data and wires the sections together.
import { DAYS, PEOPLE, BUSY, WORK_START, WORK_END, toMin } from '../core/calendar.mjs';
import { SCENARIOS, scenarioById } from '../core/scenarios.mjs';
import { BROWSER_MODELS } from '../core/providers.mjs';
import { h, card } from './dom.mjs';
import { COND_LABEL, pickStory, stripMarkdown, readable } from './model.mjs';
import { createCompare } from './compare.mjs';
import { renderStatus, renderTables, createTurnCharts, renderSecondary } from './results.mjs';
import { createTry } from './try.mjs';

const mock = new URLSearchParams(location.search).get('mock') === '1';
const $ = (id) => document.getElementById(id);

function labelOf(key) {
  const browser = key.startsWith('browser:');
  const base = browser ? key.slice(8) : key;
  const label = BROWSER_MODELS.find((m) => m.key === base)?.label ?? base;
  return browser ? `Dein Browserlauf: ${label}${mock ? ' (Testmodus)' : ''}` : label;
}

// Theme: system, light or dark, stored only when not "system".
function initTheme() {
  const buttons = [...document.querySelectorAll('[data-theme-set]')];
  const apply = (t) => {
    if (t === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
    try {
      t === 'system' ? localStorage.removeItem('mtl.theme') : localStorage.setItem('mtl.theme', t);
    } catch {}
    for (const b of buttons) {
      const on = b.dataset.themeSet === t;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
  };
  for (const b of buttons) b.addEventListener('click', () => apply(b.dataset.themeSet));
  // radio-group arrow keys
  buttons[0].parentElement.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = (buttons.findIndex((b) => b.getAttribute('aria-checked') === 'true') + d + buttons.length) % buttons.length;
    apply(buttons[i].dataset.themeSet);
    buttons[i].focus();
  });
  apply(document.documentElement.dataset.theme ?? 'system');
}

function renderStory(summary, transcripts) {
  const sc = scenarioById('release-sync');
  const thread = $('story-thread');
  const stage = $('story-card');
  const source = $('story-source');
  const verdict = $('story-verdict');
  const story = pickStory(transcripts, summary.models.map((m) => m.key), sc.id);
  let step = 0;

  function render() {
    for (const [i, li] of [...thread.children].entries()) li.firstChild.setAttribute('aria-current', i === step ? 'step' : 'false');
    if (!story) {
      stage.replaceChildren(card(null, { big: true }));
      source.textContent = 'Noch kein aufgezeichneter Lauf für dieses Gespräch. Die Messung läuft.';
      return;
    }
    const turns = story.run.turns;
    const i = Math.min(step, turns.length - 1);
    const t = turns[i];
    stage.dataset.depth = String(Math.min(i, 3));
    const reply = t?.reply ? h('p', { class: 'story-reply' }, h('span', { class: 'who' }, 'Assistent: '), stripMarkdown(t.reply)) : null;
    stage.replaceChildren(card(t?.current ?? null, { prev: turns[i - 1]?.current ?? null, grade: t?.grade, unchanged: i > 0 && !t?.proposal && !!t?.current, big: true }), reply ?? '');
    const left = sc.turns.length - 1 - i;
    const midway = t?.grade?.stale
      ? h('p', { class: 'verdict-line relapse' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, '↺'), ` Hier steht ein überholter Wunsch auf der Karte: ${staleReasons(t).join('; ')}.${carried(t, i)}`)
      : h('p', { class: 'muted' }, `Noch ${left} ${left === 1 ? 'Nachricht' : 'Nachrichten'} bis zum finalen Vorschlag.`);
    verdict.replaceChildren(...(i === sc.turns.length - 1 ? storyVerdict(summary, story) : [midway]));
  }

  thread.replaceChildren(
    ...sc.turns.map((t, i) =>
      h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            class: 'bubble',
            onclick: (e) => {
              step = i;
              render();
              e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            },
          },
          h('span', { class: 'bubble-text' }, t.user),
        ),
      ),
    ),
  );
  thread.addEventListener('keydown', (e) => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    step = Math.max(0, Math.min(sc.turns.length - 1, step + d));
    render();
    thread.children[step].firstChild.focus();
  });
  if (story) {
    const cell = summary.cells[story.model]?.[sc.id]?.[story.cond];
    source.textContent = `Echter Lauf aus der Messung: ${labelOf(story.model)}, ${COND_LABEL[story.cond]}, Lauf ${story.run.rep}${cell ? ` (einer von ${cell.n} ausgewerteten)` : ''}. Antworttexte unverändert, nur Markdown entfernt.`;
  }
  render();
  return story;
}

// A turn without a new proposal keeps the old card; say so, it is part of what the grader saw.
const carried = (t, i) => (i > 0 && !t?.proposal ? ' Der Assistent hat in dieser Antwort keinen neuen Vorschlag gemacht, also gilt die Karte von vorher weiter.' : '');
const staleReasons = (t) => (t?.grade?.fails ?? []).filter((f) => f.stale).map((f) => readable(f.why));

// The comparison opens where A and another condition differ most, so the first view shows a difference if there is one.
function widestGap(summary, transcripts) {
  let best = null;
  for (const [model, byScenario] of Object.entries(summary.cells ?? {})) {
    for (const [scenario, byCond] of Object.entries(byScenario)) {
      const a = byCond.A;
      for (const cond of ['B', 'C']) {
        const c = byCond[cond];
        if (!a?.n || !c?.n || !transcripts?.[model]?.[scenario]?.[cond]) continue;
        const gap = Math.abs(a.pass / a.n - c.pass / c.n);
        if (gap > (best?.gap ?? 0)) best = { gap, model, scenario, left: 'A', right: cond };
      }
    }
  }
  return best && { model: best.model, scenario: best.scenario, left: best.left, right: best.right };
}

function storyVerdict(summary, story) {
  const last = story.run.turns.at(-1);
  const cell = summary.cells[story.model]?.['release-sync']?.[story.cond];
  const tally = cell ? `Mit ${COND_LABEL[story.cond]} hat ${labelOf(story.model)} dieses Gespräch in ${cell.pass} von ${cell.n} ausgewerteten Läufen bestanden. In ${cell.relapse_any} von ${cell.n} Läufen stand irgendwann ein überholter Wunsch auf der Karte.` : '';
  const other = (last?.grade?.fails ?? []).filter((f) => !f.stale).map((f) => readable(f.why));
  const first = story.run.turns.findIndex((t) => t.grade?.stale);
  const midway = first >= 0 ? ` Unterwegs aber nicht: Nach Nachricht ${first + 1} stand ein überholter Wunsch auf der Karte (${staleReasons(story.run.turns[first]).join('; ')}).${carried(story.run.turns[first], first)} Klick zurück auf diese Nachricht, um die Stelle zu sehen.` : '';
  const head = {
    'relapse-final': `In diesem Lauf springt die Karte zurück. Im finalen Vorschlag steht ein überholter Wunsch: ${staleReasons(last).join('; ')}.`,
    fail: story.run.aborted ? 'Dieser Lauf wurde abgebrochen, bevor das Gespräch zu Ende war.' : `In diesem Lauf passt der finale Vorschlag nicht, aber nicht wegen eines überholten Wunschs${other.length ? `: ${other.join('; ')}` : ''}.`,
    pass: first >= 0
      ? `Der finale Vorschlag passt zu allem, was gilt. Mit dieser Variante ist in den ausgewerteten Läufen kein Lauf gescheitert, deshalb steht hier ein gelungener.${midway}`
      : 'Nein. In diesem Lauf bleibt die Karte bei dem, was gilt. Mit dieser Variante ist in den ausgewerteten Läufen kein Lauf gescheitert, deshalb steht hier ein gelungener.',
  }[story.kind];
  return [h('p', { class: `verdict-line ${story.kind === 'pass' || story.kind === 'fail' ? story.kind : 'relapse'}` }, h('span', { class: 'mark', 'aria-hidden': 'true' }, story.kind === 'pass' ? '✓' : story.kind === 'fail' ? '✗' : '↺'), ' ', head), tally && h('p', {}, tally, ' Wie das in den anderen Varianten aussieht, zeigt der Vergleich darunter.')].filter(Boolean);
}

function renderWeek() {
  const dayLen = toMin(WORK_END) - toMin(WORK_START);
  $('week-table').replaceChildren(
    h('caption', { class: 'sr-only' }, 'Belegte Zeiten pro Person und Tag, 9 bis 17 Uhr'),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Person'), DAYS.map((d) => h('th', { scope: 'col' }, d.name, h('span', { class: 'date' }, ` ${d.date.slice(0, 6)}`))))),
    h(
      'tbody',
      {},
      PEOPLE.map((p) =>
        h(
          'tr',
          { class: p.group === 'Kestrel' ? 'ext' : null },
          h('th', { scope: 'row' }, h('span', { class: 'pname' }, p.name), h('span', { class: 'prole' }, p.group === 'Kestrel' ? `${p.role}, Kestrel (extern)` : p.group ? `${p.role}, ${p.group}` : p.role)),
          DAYS.map((d) => {
            const busy = BUSY[p.name]?.[d.id] ?? [];
            return h(
              'td',
              {},
              h(
                'div',
                { class: 'track' },
                busy.map(([s, e, label]) => {
                  const w = ((toMin(e) - toMin(s)) / dayLen) * 100;
                  return h('span', { class: 'busy', style: `left:${((toMin(s) - toMin(WORK_START)) / dayLen) * 100}%;width:${w}%`, title: `${s}–${e} ${label}` }, h('span', { class: w > 60 ? 'blabel' : 'sr-only' }, w > 60 ? label : `${s}–${e} ${label}`));
                }),
                !busy.length && h('span', { class: 'sr-only' }, 'frei'),
              ),
            );
          }),
        ),
      ),
    ),
  );
  $('lures').replaceChildren(...SCENARIOS.map((s) => h('li', {}, h('h3', {}, s.title), h('p', {}, s.summary), h('p', { class: 'lure' }, h('span', { class: 'lure-label' }, 'Köder: '), s.lure))));
}

async function loadJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function main() {
  initTheme();
  renderWeek();
  $('mock-banner').hidden = !mock;
  let summary;
  let transcripts;
  let loaded = true;
  try {
    [summary, transcripts] = await Promise.all([loadJson('data/results.json'), loadJson('data/transcripts.json')]);
  } catch {
    loaded = false;
    summary = { models: [], scenarios: SCENARIOS.map((s) => ({ ...s, turns: s.turns.length })), conditions: [{}, {}, {}], reps: 20, cells: {}, pooled: {}, totals: { runs: 0 } };
    transcripts = {};
    $('results-status').textContent = 'Die Messdaten konnten nicht geladen werden. Der Browserlauf unten funktioniert trotzdem.';
  }
  const story = renderStory(summary, transcripts);
  const compare = createCompare({ transcripts, labelOf, initial: widestGap(summary, transcripts) ?? (story && { model: story.model, right: story.cond === 'A' ? 'B' : story.cond }) });
  compare.refresh();
  if (loaded) renderStatus(summary);
  const openInCompare = ({ model, scenario, cond }) => {
    compare.show({ model, scenario, left: 'A', right: cond === 'A' ? 'B' : cond, step: 0 });
    $('compare').focus();
    $('compare').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  renderTables(summary, { labelOf, onOpen: openInCompare });
  createTurnCharts(summary, { labelOf });
  renderSecondary(summary, { labelOf });
  createTry({
    mock,
    onResult: ({ model, scenario, data }) => {
      const key = `browser:${model.key}`;
      // shortcut: a new browser run replaces the previous one for the same model, scenario and variant
      ((transcripts[key] ??= {})[scenario] ??= {});
      Object.assign(transcripts[key][scenario], data);
      compare.refresh();
      return key;
    },
    onOpen: (key, scenario, conds) => openInCompare({ model: key, scenario, cond: conds.find((c) => c !== 'A') ?? 'A' }),
  });
}

main();
