// "Selbst ausprobieren": the reader's own key, straight from the browser to the provider.
// Keys never go into URLs, logs or the DOM beyond the password fields.
import { SCENARIOS, scenarioById } from '../core/scenarios.mjs';
import { runConversation } from '../core/conversation.mjs';
import { gradeRun } from '../core/grade.mjs';
import { BROWSER_MODELS, LIMITS, makeCall, estimateCost, saveKey, loadKey, isRemembered, ProviderError } from '../core/providers.mjs';
import { h, option } from './dom.mjs';
import { mockCall } from './mock.mjs';
import { toTranscript, COND_LABEL } from './model.mjs';

const nf = new Intl.NumberFormat('de-DE');
const usd = (x) => (x < 0.01 ? 'unter 0,01 $' : `etwa ${x.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`);
const PROVIDER_NAME = { anthropic: 'Anthropic', openai: 'OpenAI' };

class Cancelled extends Error {}

// Readable message for anything a run can throw. Never includes the key.
function explain(err) {
  if (err instanceof ProviderError) {
    if (err.status === 401 || err.status === 403) return `${err.message}. Der Key wurde abgelehnt. Prüf, ob er stimmt und für dieses Modell freigeschaltet ist.`;
    if (err.status === 404) return `${err.message}. Das Modell ist für diesen Key vermutlich nicht verfügbar.`;
    if (err.status === 429) return `${err.message}. Rate-Limit oder Guthaben erreicht. Warte kurz oder wähle weniger Läufe.`;
    return err.message;
  }
  if (err instanceof TypeError) return 'Die Anfrage kam nicht beim Anbieter an. Mögliche Gründe: keine Verbindung, ein Werbeblocker oder der Anbieter erlaubt keine Aufrufe direkt aus dem Browser.';
  return 'Unerwarteter Fehler beim Lauf.';
}

export function createTry({ mock, onResult, onOpen }) {
  const $ = (id) => document.getElementById(id);
  const els = {
    form: $('try-form'), keyA: $('key-anthropic'), keyO: $('key-openai'), remember: $('key-remember'), clear: $('key-clear'), keyStatus: $('key-status'),
    model: $('try-model'), scenario: $('try-scenario'), runs: $('try-runs'), price: $('try-price'), priceIn: $('price-in'), priceOut: $('price-out'),
    estimate: $('try-estimate'), start: $('try-start'), cancel: $('try-cancel'), status: $('try-status'), error: $('try-error'), result: $('try-result'),
  };
  let cancelled = false;
  let running = false;

  els.model.replaceChildren(...BROWSER_MODELS.map((m, i) => option(m.key, m.label, i === 2)));
  els.scenario.replaceChildren(...SCENARIOS.map((s) => option(s.id, s.title, s.id === 'release-sync')));
  els.runs.max = String(LIMITS.maxRunsPerCondition);

  // keys
  const keyInputs = { anthropic: els.keyA, openai: els.keyO };
  for (const [p, input] of Object.entries(keyInputs)) input.value = loadKey(p);
  els.remember.checked = isRemembered('anthropic') || isRemembered('openai');
  const keyStatus = () => {
    const stored = Object.entries(keyInputs).filter(([, i]) => i.value).map(([p]) => PROVIDER_NAME[p]);
    els.keyStatus.textContent = stored.length ? `${stored.join(' und ')}: gespeichert ${els.remember.checked ? 'auf diesem Gerät, bis du ihn löschst' : 'nur für diesen Tab'}.` : 'Kein Key gespeichert.';
  };
  const store = () => {
    for (const [p, input] of Object.entries(keyInputs)) saveKey(p, input.value.trim(), { remember: els.remember.checked });
    keyStatus();
  };
  els.keyA.addEventListener('change', store);
  els.keyO.addEventListener('change', store);
  els.remember.addEventListener('change', store);
  els.clear.addEventListener('click', () => {
    for (const [p, input] of Object.entries(keyInputs)) {
      input.value = '';
      saveKey(p, '');
    }
    els.remember.checked = false;
    keyStatus();
    update();
  });
  keyStatus();

  const selection = () => {
    const model = BROWSER_MODELS.find((m) => m.key === els.model.value);
    const conditions = [...els.form.querySelectorAll('input[name=try-cond]:checked')].map((i) => i.value);
    const runs = Math.round(Number(els.runs.value));
    const pi = Number.parseFloat(els.priceIn.value);
    const po = Number.parseFloat(els.priceOut.value);
    const openaiPrice = !model.price && pi >= 0 && po >= 0 ? { input: pi, output: po } : null;
    return { model, scenario: scenarioById(els.scenario.value), conditions, runs, openaiPrice };
  };

  function update() {
    const s = selection();
    els.price.hidden = !!s.model.price;
    let problem = null;
    if (!s.conditions.length) problem = 'Wähl mindestens eine Variante.';
    else if (!(s.runs >= 1 && s.runs <= LIMITS.maxRunsPerCondition)) problem = `Läufe pro Variante: 1 bis ${LIMITS.maxRunsPerCondition}.`;
    const est = problem ? null : estimateCost(s);
    if (est && !est.withinLimits) problem = `Das wären ${est.calls} Aufrufe, erlaubt sind höchstens ${LIMITS.maxCalls}. Wähl weniger Läufe oder Varianten.`;
    if (!problem && !mock && !loadKey(s.model.provider)) problem = `Für ${s.model.label} fehlt noch ein ${PROVIDER_NAME[s.model.provider]}-Key.`;
    if (est) {
      const money = est.usd == null ? 'Kosten unbekannt, solange kein Preis eingetragen ist' : `Kosten ${usd(est.usd)}`;
      els.estimate.textContent = `Geschätzt: ${est.calls} Aufrufe, rund ${nf.format(est.input)} Input- und ${nf.format(est.output)} Output-Tokens. ${money}. Die Schätzung ist bewusst großzügig.`;
      els.start.textContent = `Starten: ${est.calls} Aufrufe${est.usd == null ? '' : `, ${usd(est.usd)}`}`;
    } else {
      els.estimate.textContent = '';
      els.start.textContent = 'Starten';
    }
    if (problem) els.estimate.textContent = `${els.estimate.textContent} ${problem}`.trim();
    els.start.disabled = running || !!problem;
  }
  els.form.addEventListener('input', update);
  els.form.addEventListener('change', update);
  update();

  els.cancel.addEventListener('click', () => {
    cancelled = true;
    els.status.textContent = 'Wird nach dem laufenden Aufruf abgebrochen …';
  });

  els.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (running) return;
    const s = selection();
    const est = estimateCost(s);
    if (!est.withinLimits) return;
    running = true;
    cancelled = false;
    els.cancel.disabled = false;
    els.error.hidden = true;
    els.result.replaceChildren();
    update();
    const apiKey = mock ? '' : loadKey(s.model.provider);
    const out = {};
    let done = 0;
    let stopped = null;
    try {
      for (let rep = 1; rep <= s.runs && !stopped; rep++) {
        for (const cond of s.conditions) {
          const base = mock ? mockCall({ scenario: s.scenario, condition: cond, rep, delay: 120 }) : makeCall({ model: s.model, apiKey });
          const call = async (args) => {
            if (cancelled) throw new Cancelled();
            els.status.textContent = `Aufruf ${done + 1} von etwa ${est.calls}: ${COND_LABEL[cond]}, Lauf ${rep}.`;
            const r = await base(args);
            done += 1;
            return r;
          };
          const turns = [];
          try {
            await runConversation({ scenario: s.scenario, condition: cond, call, onTurn: (t) => turns.push(t) });
          } catch (err) {
            stopped = err;
          }
          const aborted = !!stopped;
          const g = gradeRun(s.scenario, turns, { aborted });
          const slot = (out[cond] ??= { reps: [], runs: [] });
          slot.reps.push({ rep, pass: g.pass, relapse: g.relapse_any });
          slot.runs.push(toTranscript({ rep, turns, aborted }, g));
          if (stopped) break;
        }
      }
    } finally {
      running = false;
      els.cancel.disabled = true;
    }
    const conds = Object.keys(out);
    if (stopped && !(stopped instanceof Cancelled)) {
      els.error.textContent = explain(stopped);
      els.error.hidden = false;
    }
    const summary = conds.map((c) => `${COND_LABEL[c]}: ${out[c].reps.filter((r) => r.pass).length} von ${out[c].reps.length} bestanden`).join(', ');
    els.status.textContent = conds.length ? `${stopped instanceof Cancelled ? 'Abgebrochen' : stopped ? 'Mit Fehler beendet' : 'Fertig'} nach ${done} Aufrufen. ${summary}.` : 'Kein Lauf zustande gekommen.';
    if (conds.length) {
      const key = onResult({ model: s.model, scenario: s.scenario.id, data: out, mock });
      els.result.replaceChildren(h('button', { type: 'button', class: 'btn primary', onclick: () => onOpen(key, s.scenario.id, conds) }, 'Im Vergleich ansehen'));
    }
    update();
  });
}
