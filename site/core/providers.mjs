// Direct calls from the browser to the providers, with the reader's own key. Plain fetch, no SDK,
// so the page loads no third-party code. Keys go only into the request header, never into URLs,
// errors or logs. Same prompt format as the CLI measurement, but without any CLI harness.
import { SYSTEM_PROMPT, OUTPUT_SCHEMA, EMPTY_DRAFT, userContent } from './prompts.mjs';

// Prices in $ per million tokens. Claude: claude-api skill, cached 2026-11-03.
// OpenAI prices are not in this repo; the page asks the reader for them.
export const BROWSER_MODELS = [
  { key: 'claude-opus-5-5', label: 'Claude Opus 5.5', provider: 'anthropic', model: 'claude-opus-5-5', price: { input: 4, output: 20 } },
  { key: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', provider: 'anthropic', model: 'claude-sonnet-5-5', price: { input: 2, output: 10 } },
  { key: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', provider: 'anthropic', model: 'claude-haiku-5-5', price: { input: 0.1, output: 0.5 } },
  { key: 'gpt-6.2-sol', label: 'GPT-6.2-Sol', provider: 'openai', model: 'gpt-6.2-sol', price: null },
  { key: 'gpt-6.3-astra', label: 'GPT-6.3-Astra', provider: 'openai', model: 'gpt-6.3-astra', price: null },
];

export const LIMITS = { maxRunsPerCondition: 5, maxCalls: 150 };

export class ProviderError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function errorText(res) {
  try {
    const body = await res.json();
    return body?.error?.message ?? res.statusText;
  } catch {
    return res.statusText;
  }
}

function parseJson(text, provider) {
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError(`${provider}: Antwort ist kein JSON`);
  }
}

export async function callAnthropic({ apiKey, model, system, user, schema, effort = 'low', fetchImpl = fetch }) {
  const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      // required for CORS requests from a browser
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 8000,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort, format: { type: 'json_schema', schema } },
    }),
  });
  if (!res.ok) throw new ProviderError(`Anthropic ${res.status}: ${await errorText(res)}`, res.status);
  const body = await res.json();
  if (body.stop_reason === 'refusal') throw new ProviderError('Anthropic: Anfrage abgelehnt (refusal)');
  if (body.stop_reason === 'max_tokens') throw new ProviderError('Anthropic: Antwort abgeschnitten (max_tokens)');
  const text = (body.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  return { parsed: parseJson(text, 'Anthropic'), usage: { input_tokens: body.usage?.input_tokens ?? 0, output_tokens: body.usage?.output_tokens ?? 0 }, model_reported: body.model };
}

export async function callOpenAI({ apiKey, model, system, user, schema, effort = 'low', fetchImpl = fetch }) {
  const res = await fetchImpl('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      instructions: system,
      input: user,
      reasoning: { effort },
      text: { format: { type: 'json_schema', name: 'turn', schema, strict: true } },
      store: false,
    }),
  });
  if (!res.ok) throw new ProviderError(`OpenAI ${res.status}: ${await errorText(res)}`, res.status);
  const body = await res.json();
  if (body.status && body.status !== 'completed') throw new ProviderError(`OpenAI: Status ${body.status}`);
  const text = (body.output ?? []).filter((o) => o.type === 'message').flatMap((o) => o.content ?? []).filter((c) => c.type === 'output_text').map((c) => c.text).join('');
  return { parsed: parseJson(text, 'OpenAI'), usage: { input_tokens: body.usage?.input_tokens ?? 0, output_tokens: body.usage?.output_tokens ?? 0 }, model_reported: body.model };
}

export function makeCall({ model, apiKey, fetchImpl }) {
  const fn = model.provider === 'anthropic' ? callAnthropic : callOpenAI;
  return ({ system, user, schema }) => fn({ apiKey, model: model.model, system, user, schema, fetchImpl });
}

// Rough token estimate before a run: ~3.5 characters per token for German text, plus a typical
// reply (text, proposal, draft) per turn. Deliberately generous.
const CHARS_PER_TOKEN = 3.5;
const REPLY_CHARS = 1400;
const OUTPUT_TOKENS_PER_TURN = 900; // includes some thinking at effort low

export function estimateTokens({ scenario, condition }) {
  const fakeReply = 'x'.repeat(REPLY_CHARS / 2);
  const history = [];
  let input = 0;
  for (const turn of scenario.turns) {
    const user = userContent({ condition, history, draft: EMPTY_DRAFT, current: null, message: turn.user });
    input += (SYSTEM_PROMPT.length + JSON.stringify(OUTPUT_SCHEMA).length + user.length + (condition === 'A' ? 0 : REPLY_CHARS / 2)) / CHARS_PER_TOKEN;
    history.push({ role: 'user', text: turn.user }, { role: 'assistant', text: fakeReply, proposal: null });
  }
  return { input: Math.ceil(input), output: scenario.turns.length * OUTPUT_TOKENS_PER_TURN, calls: scenario.turns.length };
}

export function estimateCost({ scenario, conditions, runs, model, openaiPrice = null }) {
  const price = model.price ?? openaiPrice;
  let input = 0;
  let output = 0;
  let calls = 0;
  for (const condition of conditions) {
    const t = estimateTokens({ scenario, condition });
    input += t.input * runs;
    output += t.output * runs;
    calls += t.calls * runs;
  }
  const usd = price ? (input * price.input + output * price.output) / 1e6 : null;
  return { input, output, calls, usd, withinLimits: runs <= LIMITS.maxRunsPerCondition && calls <= LIMITS.maxCalls };
}

// Key storage: sessionStorage by default, localStorage only after an explicit opt-in.
const KEY = (provider) => `mtl.key.${provider}`;
export function saveKey(provider, value, { remember = false, session = globalThis.sessionStorage, local = globalThis.localStorage } = {}) {
  session.removeItem(KEY(provider));
  local.removeItem(KEY(provider));
  if (!value) return;
  (remember ? local : session).setItem(KEY(provider), value);
}
export function loadKey(provider, { session = globalThis.sessionStorage, local = globalThis.localStorage } = {}) {
  return session.getItem(KEY(provider)) ?? local.getItem(KEY(provider)) ?? '';
}
export function isRemembered(provider, { local = globalThis.localStorage } = {}) {
  return local.getItem(KEY(provider)) != null;
}
