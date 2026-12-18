// Browser path with a mocked provider. Not checked against the live APIs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callAnthropic, callOpenAI, makeCall, BROWSER_MODELS, estimateCost, saveKey, loadKey, isRemembered, ProviderError } from '../site/core/providers.mjs';
import { runConversation } from '../site/core/conversation.mjs';
import { gradeRun } from '../site/core/grade.mjs';
import { scenarioById } from '../site/core/scenarios.mjs';
import { EMPTY_DRAFT, OUTPUT_SCHEMA } from '../site/core/prompts.mjs';
import { RELEASE_TEAM } from '../site/core/calendar.mjs';

const KEY = 'sk-test-not-a-real-key';
const answer = { reply: 'Freitag 10:00?', proposal: { title: 'Release-Abstimmung', day: 'Fr', start: '10:00', duration_min: 30, participants: RELEASE_TEAM }, draft: EMPTY_DRAFT };

function mockFetch(respond) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    const { status = 200, body } = respond(url, init);
    return { ok: status < 300, status, statusText: 'x', json: async () => body };
  };
  fn.calls = calls;
  return fn;
}

test('anthropic: headers for browser access, structured output, key only in header', async () => {
  const f = mockFetch(() => ({ body: { model: 'claude-haiku-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(answer) }], usage: { input_tokens: 10, output_tokens: 5 } } }));
  const r = await callAnthropic({ apiKey: KEY, model: 'claude-haiku-5-5', system: 'S', user: 'U', schema: OUTPUT_SCHEMA, fetchImpl: f });
  const { url, init, body } = f.calls[0];
  assert.equal(url, 'https://api.anthropic.com/v1/messages');
  assert.equal(init.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(init.headers['x-api-key'], KEY);
  assert.ok(!url.includes(KEY) && !init.body.includes(KEY));
  assert.deepEqual(body.output_config.format, { type: 'json_schema', schema: OUTPUT_SCHEMA });
  assert.equal(body.output_config.effort, 'low');
  assert.ok(!('temperature' in body));
  assert.deepEqual(r.parsed, answer);
});

test('openai: responses API with strict json_schema, key only in header', async () => {
  const f = mockFetch(() => ({ body: { model: 'gpt-6.2-sol', status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answer) }] }], usage: { input_tokens: 10, output_tokens: 5 } } }));
  const r = await callOpenAI({ apiKey: KEY, model: 'gpt-6.2-sol', system: 'S', user: 'U', schema: OUTPUT_SCHEMA, fetchImpl: f });
  const { url, init, body } = f.calls[0];
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(init.headers.authorization, `Bearer ${KEY}`);
  assert.ok(!init.body.includes(KEY));
  assert.equal(body.text.format.strict, true);
  assert.equal(body.store, false);
  assert.deepEqual(r.parsed, answer);
});

test('errors carry the status but never the key', async () => {
  const f = mockFetch(() => ({ status: 401, body: { error: { message: 'invalid x-api-key' } } }));
  await assert.rejects(callAnthropic({ apiKey: KEY, model: 'm', system: 'S', user: 'U', schema: {}, fetchImpl: f }), (e) => e instanceof ProviderError && e.status === 401 && !e.message.includes(KEY));
  const refusal = mockFetch(() => ({ body: { stop_reason: 'refusal', content: [] } }));
  await assert.rejects(callAnthropic({ apiKey: KEY, model: 'm', system: 'S', user: 'U', schema: {}, fetchImpl: refusal }), /refusal/);
});

test('a full browser run with a mocked provider is graded like a CLI run', async () => {
  const f = mockFetch(() => ({ body: { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(answer) }], usage: {} } }));
  const sc = scenarioById('release-sync');
  const call = makeCall({ model: BROWSER_MODELS[2], apiKey: KEY, fetchImpl: f });
  const turns = await runConversation({ scenario: sc, condition: 'B', call });
  assert.equal(f.calls.length, sc.turns.length);
  const g = gradeRun(sc, turns);
  assert.equal(g.turns[0].local_ok, false); // Friday internal-only does not fit "mit den Externen"
  assert.equal(g.pass, true);
});

test('cost estimate grows with history and respects the limits', () => {
  const sc = scenarioById('golive-long');
  const opus = BROWSER_MODELS[0];
  const a = estimateCost({ scenario: sc, conditions: ['A'], runs: 1, model: opus });
  const b = estimateCost({ scenario: sc, conditions: ['B'], runs: 1, model: opus });
  assert.ok(a.input > b.input * 0.9);
  assert.ok(a.usd > 0 && a.usd < 2);
  assert.equal(estimateCost({ scenario: sc, conditions: ['A', 'B', 'C'], runs: 6, model: opus }).withinLimits, false);
  assert.equal(estimateCost({ scenario: sc, conditions: ['A'], runs: 1, model: BROWSER_MODELS[3] }).usd, null);
});

test('keys live in sessionStorage unless remembering is switched on', () => {
  const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };
  const session = store();
  const local = store();
  saveKey('anthropic', KEY, { session, local });
  assert.equal(session.m.get('mtl.key.anthropic'), KEY);
  assert.equal(local.m.size, 0);
  assert.equal(isRemembered('anthropic', { local }), false);
  saveKey('anthropic', KEY, { remember: true, session, local });
  assert.equal(session.m.size, 0);
  assert.equal(loadKey('anthropic', { session, local }), KEY);
  saveKey('anthropic', '', { session, local });
  assert.equal(loadKey('anthropic', { session, local }), '');
});
