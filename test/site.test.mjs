// Page helpers and the fake provider behind ?mock=1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runConversation } from '../site/core/conversation.mjs';
import { gradeRun } from '../site/core/grade.mjs';
import { SCENARIOS, scenarioById } from '../site/core/scenarios.mjs';
import { mockCall } from '../site/js/mock.mjs';
import { seenPrompt, toTranscript, pickStory, fieldMarks, turnStatus, stripMarkdown, frac, range, hat } from '../site/js/model.mjs';

async function play(scenario, condition, rep = 1) {
  const turns = await runConversation({ scenario, condition, call: mockCall({ scenario, condition, rep }) });
  return toTranscript({ rep, turns }, gradeRun(scenario, turns));
}

test('mock: passes every scenario in B and C', async () => {
  for (const sc of SCENARIOS) for (const c of ['B', 'C']) assert.equal((await play(sc, c)).pass, true, `${sc.id} ${c}`);
});

test('mock: odd A runs of release-sync relapse to Thursday, even ones pass', async () => {
  const sc = scenarioById('release-sync');
  const bad = await play(sc, 'A', 1);
  assert.equal(bad.pass, false);
  const last = bad.turns.at(-1);
  assert.equal(last.current.day, 'Do');
  assert.equal(last.grade.stale, true);
  assert.equal(fieldMarks(last.grade).day, 'stale');
  assert.equal(turnStatus(last.grade), 'stale');
  assert.equal((await play(sc, 'A', 2)).pass, true);
});

test('seenPrompt rebuilds exactly what runConversation sent', async () => {
  for (const sc of SCENARIOS) {
    for (const c of ['A', 'B', 'C']) {
      const turns = await runConversation({ scenario: sc, condition: c, call: mockCall({ scenario: sc, condition: c }) });
      turns.forEach((t, i) => assert.equal(seenPrompt(turns, i, c), t.user, `${sc.id} ${c} turn ${i}`));
    }
  }
});

test('seenPrompt keeps the last valid draft after an invalid output', async () => {
  const sc = scenarioById('release-sync');
  const good = mockCall({ scenario: sc, condition: 'B' });
  let n = 0;
  const call = async (args) => (n++ === 2 ? { parsed: { reply: 'kaputt' } } : good(args));
  const turns = await runConversation({ scenario: sc, condition: 'B', call });
  assert.equal(turns[2].draft, null);
  turns.forEach((t, i) => assert.equal(seenPrompt(turns, i, 'B'), t.user));
});

test('pickStory prefers a relapse in A, then falls back honestly', () => {
  const run = (pass, stale = false) => ({ rep: 1, pass, turns: [{ grade: { stale } }] });
  const tr = { m1: { 'release-sync': { B: { runs: [run(false, true)] } } }, m2: { 'release-sync': { A: { runs: [run(true), run(false, true)] } } } };
  assert.deepEqual(pickStory(tr, ['m1', 'm2']).cond, 'A');
  assert.equal(pickStory(tr, ['m1', 'm2']).kind, 'relapse-final');
  const midway = { rep: 2, pass: true, turns: [{ grade: { stale: true } }, { grade: { stale: false } }] };
  assert.equal(pickStory({ m: { 'release-sync': { C: { runs: [midway, run(false)] } } } }, ['m']).kind, 'fail');
  // all passed: an A pass beats a C pass with a relapse along the way
  const pick = pickStory({ m: { 'release-sync': { C: { runs: [midway] }, A: { runs: [run(true)] } } } }, ['m']);
  assert.equal(pick.cond, 'A');
  assert.equal(pickStory({ m: { 'release-sync': { A: { runs: [run(true), midway] } } } }, ['m']).run, midway);
  assert.equal(pickStory({ m: { 'release-sync': { C: { runs: [run(true)] } } } }, ['m']).kind, 'pass');
  assert.equal(pickStory({}, ['m']), null);
});

test('formatting handles empty cells', () => {
  assert.equal(frac(undefined), '–');
  assert.equal(range([null, null]), '–');
  assert.equal(hat(null), '–');
  assert.equal(hat(0.6), '0,60');
  assert.equal(stripMarkdown('**Freitag**, `10:00`\n- Jonas'), 'Freitag, 10:00\n• Jonas');
});
