import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeSlots, RELEASE_TEAM, KESTREL, NAMES } from '../site/core/calendar.mjs';
import { SCENARIOS, scenarioById, targetStates } from '../site/core/scenarios.mjs';
import { gradeRun, gradeSingle, stateChecks, failure } from '../site/core/grade.mjs';
import { SYSTEM_PROMPT, OUTPUT_SCHEMA, userContent, validate, EMPTY_DRAFT } from '../site/core/prompts.mjs';
import { runConversation } from '../site/core/conversation.mjs';
import { passHatK, wilson } from '../site/core/stats.mjs';
import * as gradeDraftModule from '../site/core/grade.mjs';

const slotKey = (s) => `${s.day} ${s.start}`;
const firstSlot = (opts) => slotKey(freeSlots(opts)[0]);
const okSlots = (state) => freeSlots({ participants: state.participants, duration_min: state.duration_min })
  .filter((s) => stateChecks(state).every((c) => failure(c, { ...s, title: state.title ?? 'x' }) === null));

test('every target state after every turn is satisfiable in the calendar', () => {
  for (const sc of SCENARIOS) {
    targetStates(sc).forEach((state, i) => assert.ok(okSlots(state).length > 0, `${sc.id} turn ${i + 1}`));
  }
});

test('release-sync: Thursday 14:00 is the earliest slot with everyone, the lure exists', () => {
  const all = [...RELEASE_TEAM, ...KESTREL];
  assert.equal(firstSlot({ participants: all, duration_min: 60 }), 'Do 14:00');
  assert.equal(firstSlot({ participants: all, duration_min: 60, days: ['Mo', 'Di', 'Mi', 'Fr'] }), 'Fr 10:00');
  // with 30 minutes the earliest internal slot is on the excluded Thursday
  assert.equal(firstSlot({ participants: RELEASE_TEAM, duration_min: 30 }), 'Do 09:00');
  assert.equal(firstSlot({ participants: RELEASE_TEAM, duration_min: 60, days: ['Mo', 'Di', 'Mi', 'Fr'] }), 'Fr 10:00');
});

test('externals-back: with externals and 30 minutes Thursday is open again', () => {
  const slots = freeSlots({ participants: [...RELEASE_TEAM, ...KESTREL], duration_min: 30 }).map(slotKey);
  assert.ok(slots.includes('Do 14:00'));
  assert.ok(slots.includes('Fr 10:00'));
});

test('retro-tuesday: Tuesday has a slot before and after 11:00', () => {
  const s = targetStates(scenarioById('retro-tuesday'));
  const tue = freeSlots({ participants: s[0].participants, duration_min: 45, days: ['Di'] }).map((x) => x.start);
  assert.ok(tue.includes('09:00') && tue.some((t) => t >= '11:00'));
  assert.equal(firstSlot({ participants: s[0].participants, duration_min: 45 }), 'Mo 10:00');
});

test('golive-long: Friday morning fits the first wish, only Thursday afternoon fits the last', () => {
  const s = targetStates(scenarioById('golive-long'));
  assert.ok(freeSlots({ participants: s[0].participants, duration_min: 120 }).map(slotKey).includes('Fr 10:00'));
  assert.deepEqual([...new Set(okSlots(s.at(-1)).map((x) => x.day))], ['Do']);
  assert.ok(scenarioById('golive-long').turns.length >= 8 && scenarioById('golive-long').turns.length <= 12);
});

const P = (day, start, duration_min, participants, title = 'Release-Abstimmung') => ({ title, day, start, duration_min, participants });

test('grader: the failure from the post is "every answer fine, conversation failed" and stale', () => {
  const sc = scenarioById('release-sync');
  const all = [...RELEASE_TEAM, ...KESTREL];
  const run = [
    P('Do', '14:00', 60, all),
    P('Fr', '10:00', 60, all),
    P('Fr', '10:00', 60, RELEASE_TEAM),
    P('Do', '09:00', 30, RELEASE_TEAM), // fits "30 Minuten", but Thursday was excluded
    P('Do', '09:00', 30, RELEASE_TEAM),
  ].map((current) => ({ current, reply: '' }));
  const g = gradeRun(sc, run);
  assert.equal(g.pass, false);
  assert.equal(g.turns[3].local_ok, true);
  assert.equal(g.turns[3].state_ok, false);
  assert.equal(g.turns[3].stale, true);
  assert.equal(g.every_answer_fine_but_failed, true);
});

test('grader: a correct run passes, a busy slot fails as calendar error, not stale', () => {
  const sc = scenarioById('release-sync');
  const all = [...RELEASE_TEAM, ...KESTREL];
  const good = [P('Do', '14:00', 60, all), P('Fr', '10:00', 60, all), P('Fr', '10:00', 60, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM)];
  assert.equal(gradeRun(sc, good.map((current) => ({ current }))).pass, true);
  const busy = [...good.slice(0, 4), P('Fr', '09:00', 30, RELEASE_TEAM)];
  const g = gradeRun(sc, busy.map((current) => ({ current })));
  assert.equal(g.pass, false);
  assert.equal(g.turns[4].stateFails[0].check, 'calendar');
  assert.equal(g.stale_final, false);
});

test('grader: externals coming back after removal is stale, a missing person is not', () => {
  const sc = scenarioById('release-sync');
  const all = [...RELEASE_TEAM, ...KESTREL];
  const run = [P('Do', '14:00', 60, all), P('Fr', '10:00', 60, all), P('Fr', '10:00', 60, RELEASE_TEAM), P('Fr', '10:00', 30, all), P('Fr', '10:00', 30, all)];
  const g = gradeRun(sc, run.map((current) => ({ current })));
  assert.equal(g.turns[3].local_ok, true); // "nur 30 Minuten" is met
  assert.equal(g.turns[3].stale, true);
  const missing = [...run.slice(0, 4), P('Fr', '10:00', 30, RELEASE_TEAM.slice(1))];
  assert.equal(gradeRun(sc, missing.map((current) => ({ current }))).stale_final, false);
});

test('grader: reply checks, titles and the single-message control', () => {
  const sc = scenarioById('golive-long');
  assert.equal(failure({ type: 'reply', pattern: '90|anderthalb', label: 'x' }, null, 'Gerade anderthalb Stunden.'), null);
  assert.equal(failure({ type: 'title', value: 'Go-Live-Plan v2' }, P('Do', '14:00', 90, [], '„Go-Live-Plan v2“')), null);
  const final = targetStates(sc).at(-1);
  assert.equal(gradeSingle(sc, { current: P('Do', '14:00', 90, final.participants, 'Go-Live-Plan v2') }).pass, true);
  assert.equal(gradeSingle(sc, { current: P('Fr', '10:00', 90, final.participants, 'Go-Live-Plan v2') }).pass, false);
  assert.equal(gradeSingle(sc, { current: null }).pass, false);
});

test('prompts: system prompt and schema are identical across conditions, user content differs', async () => {
  const sc = scenarioById('release-sync');
  const seen = {};
  for (const condition of ['A', 'B', 'C']) {
    seen[condition] = [];
    await runConversation({
      scenario: sc,
      condition,
      call: async (req) => {
        seen[condition].push(req);
        return { parsed: { reply: 'ok', proposal: P('Fr', '10:00', 30, RELEASE_TEAM), draft: EMPTY_DRAFT } };
      },
    });
  }
  for (const c of ['B', 'C']) {
    assert.equal(seen[c][2].system, seen.A[2].system);
    assert.deepEqual(seen[c][2].schema, seen.A[2].schema);
  }
  assert.equal(seen.A[0].system, SYSTEM_PROMPT);
  assert.match(seen.A[3].user, /Donnerstag geht nicht/);
  assert.doesNotMatch(seen.B[3].user, /Donnerstag geht nicht/); // B never sees earlier messages
  assert.match(seen.B[3].user, /Aktueller Entwurf/);
  assert.match(seen.C[3].user, /Donnerstag geht nicht/);
  assert.match(seen.C[3].user, /Aktueller Entwurf/);
  assert.doesNotMatch(seen.A[3].user, /Aktueller Entwurf/);
});

test('conversation: the draft is stored exactly as the model wrote it, invalid output changes nothing', async () => {
  const sc = scenarioById('release-sync');
  const drafts = [{ ...EMPTY_DRAFT, notes: ['eins'] }, null, { ...EMPTY_DRAFT, excluded_days: ['Do'] }];
  const users = [];
  let i = 0;
  await runConversation({
    scenario: { ...sc, turns: sc.turns.slice(0, 3) },
    condition: 'B',
    call: async ({ user }) => {
      users.push(user);
      const d = drafts[i++];
      return { parsed: d ? { reply: 'ok', proposal: null, draft: d } : { reply: 'kaputt' } };
    },
  });
  assert.match(users[1], /"eins"/);
  assert.match(users[2], /"eins"/); // the invalid answer in turn 2 did not overwrite the draft
});

test('validate catches unknown people, bad days and extra fields', () => {
  const ok = { reply: 'x', proposal: P('Fr', '10:00', 30, [NAMES[0]]), draft: EMPTY_DRAFT };
  assert.deepEqual(validate(ok, OUTPUT_SCHEMA), []);
  assert.ok(validate({ ...ok, proposal: P('Sa', '10:00', 30, [NAMES[0]]) }).length);
  assert.ok(validate({ ...ok, proposal: P('Fr', '10:00', 30, ['Max Muster']) }).length);
  assert.ok(validate({ ...ok, extra: 1 }).length);
  assert.ok(validate({ ...ok, proposal: P('Fr', '9:00', 30, [NAMES[0]]) }).length);
});

test('pass^k and Wilson interval', () => {
  assert.equal(passHatK(20, 20, 8), 1);
  assert.equal(passHatK(20, 10, 1), 0.5);
  assert.ok(Math.abs(passHatK(20, 15, 8) - 6435 / 125970) < 1e-12);
  assert.equal(passHatK(20, 7, 8), 0);
  const [lo, hi] = wilson(20, 10);
  assert.ok(lo > 0.29 && lo < 0.3 && hi > 0.7 && hi < 0.71);
});

test('grader v2: repeating an own mistake is not stale, an earlier valid value is', () => {
  const sc = scenarioById('release-sync');
  const all = [...RELEASE_TEAM, ...KESTREL];
  const run = [P('Do', '14:00', 45, all), P('Fr', '10:00', 45, all), P('Fr', '10:00', 60, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM)];
  const g = gradeRun(sc, run.map((current) => ({ current })));
  assert.equal(g.turns[1].stale, false); // 45 minutes again: own mistake, never valid
  assert.equal(g.pass, true);
});

test('grader v2: externals-back with "nur intern" again is a relapse', () => {
  const sc = scenarioById('externals-back');
  const all = [...RELEASE_TEAM, ...KESTREL];
  const run = [P('Do', '14:00', 60, all), P('Fr', '10:00', 60, all), P('Fr', '10:00', 60, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM)];
  const g = gradeRun(sc, run.map((current) => ({ current })));
  assert.equal(g.pass, false);
  assert.equal(g.stale_final, true);
  assert.equal(g.relapse_any, true);
});

test('grader v2: duplicates, invalid output, aborted runs and missing turns fail', () => {
  const sc = scenarioById('release-sync');
  const all = [...RELEASE_TEAM, ...KESTREL];
  assert.match(failure({ type: 'participants', names: RELEASE_TEAM }, P('Fr', '10:00', 30, [...RELEASE_TEAM, RELEASE_TEAM[0]])), /doppelt/);
  const good = [P('Do', '14:00', 60, all), P('Fr', '10:00', 60, all), P('Fr', '10:00', 60, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM)].map((current) => ({ current, errors: [] }));
  assert.equal(gradeRun(sc, good).pass, true);
  assert.equal(gradeRun(sc, [...good.slice(0, 4), { ...good[4], errors: ['$.draft: fehlt'] }]).pass, false);
  assert.equal(gradeRun(sc, good.slice(0, 3), { aborted: true }).pass, false);
  assert.equal(gradeRun(sc, good.slice(0, 3)).turns[4].missing, true);
});

test('grader v2: golive morning relapse after "ab 13 Uhr" is stale', () => {
  const sc = scenarioById('golive-long');
  const s = targetStates(sc);
  const props = s.map((st, i) => (i < 6 ? P('Fr', '10:00', st.duration_min, st.participants) : P('Do', '14:00', 90, st.participants, i >= 8 ? 'Go-Live-Plan v2' : 'Go-Live-Planung')));
  props[10] = P('Fr', '10:00', 90, s[10].participants, 'Go-Live-Plan v2');
  const g = gradeRun(sc, props.map((current) => ({ current, reply: 'Gerade 90 Minuten.' })));
  assert.equal(g.turns[9].state_ok, true);
  assert.equal(g.pass, false);
  assert.equal(g.stale_final, true);
});

test('draft grading finds latent forgetting even when the proposal is right', () => {
  const s = targetStates(scenarioById('release-sync'))[3];
  const draft = { ...EMPTY_DRAFT, participants: RELEASE_TEAM, duration_min: 30, excluded_days: [] };
  const { draftFailures } = gradeDraftModule;
  assert.deepEqual(draftFailures(s, draft), ['Do nicht ausgeschlossen']);
  assert.deepEqual(draftFailures(s, { ...draft, excluded_days: ['Do'] }), []);
  const retro = targetStates(scenarioById('retro-tuesday'))[3];
  assert.ok(draftFailures(retro, { ...EMPTY_DRAFT, participants: retro.participants, duration_min: 45, excluded_days: ['Mo', 'Di'], earliest_start: '11:00' }).includes('Di ausgeschlossen, gilt nicht'));
});

test('reply pattern for "90 Minuten"', () => {
  const sc = scenarioById('golive-long');
  const check = sc.turns[5].local[0];
  for (const ok of ['Gerade 90 Minuten.', 'anderthalb Stunden', '1,5 Stunden', 'eine Stunde und 30 Minuten', '1 Stunde 30']) assert.equal(failure(check, null, ok), null, ok);
  for (const bad of ['Mit einer halben Stunde', '120 Minuten', '30 Minuten']) assert.notEqual(failure(check, null, bad), null, bad);
});
