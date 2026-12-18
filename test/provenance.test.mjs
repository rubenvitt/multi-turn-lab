// Conditions D and E: app-kept state with origin, validation rules, proposal check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SYSTEM_PROMPT } from '../site/core/prompts.mjs';
import { RELEASE_TEAM, KESTREL } from '../site/core/calendar.mjs';
import { scenarioById, targetStates } from '../site/core/scenarios.mjs';
import { gradeRun, draftFailures } from '../site/core/grade.mjs';
import { SYSTEM_PREFIX, SYSTEM_PROMPT_STATE, STATE_OUTPUT_SCHEMA, applyOperations, checkProposal, projectDraft, runStateConversation, stateUserContent, normQuote } from '../site/core/provenance.mjs';

const MSG = ['Finde bitte einen Termin für die Release-Abstimmung nächste Woche, eine Stunde, mit dem Release-Team.', 'Donnerstag geht nicht.', 'Erst mal nur intern, ohne die Externen.'];
const said = (op, field, value, message, quote) => ({ op, field, value, origin: 'said', message, quote, reason: null, based_on: [] });
const inferred = (op, field, value, reason, based_on) => ({ op, field, value, origin: 'inferred', message: null, quote: null, reason, based_on });
const P = (day, start, duration_min, participants, title = 'Release-Abstimmung') => ({ title, day, start, duration_min, participants });

test('prompt: everything before the output section is byte-identical to v1', () => {
  assert.ok(SYSTEM_PROMPT.startsWith(SYSTEM_PREFIX));
  assert.ok(SYSTEM_PROMPT_STATE.startsWith(SYSTEM_PREFIX));
  assert.ok(SYSTEM_PREFIX.length > 1000 && SYSTEM_PREFIX.includes('Regeln:'));
  assert.notEqual(SYSTEM_PROMPT_STATE, SYSTEM_PROMPT);
});

test('quote check: substring of the named message, case and quotation marks do not matter', () => {
  const ok = applyOperations([], [said('add', 'excluded_days', 'Do', 2, '„donnerstag  geht nicht“')], { messages: MSG, turn: 1 });
  assert.equal(ok.rejected.length, 0);
  assert.equal(ok.state[0].id, 'excluded_days:Do');
  const wrongMsg = applyOperations([], [said('add', 'excluded_days', 'Do', 1, 'Donnerstag geht nicht')], { messages: MSG, turn: 1 });
  assert.match(wrongMsg.rejected[0].reason, /Zitat steht nicht in Nachricht 1/);
  assert.match(applyOperations([], [said('add', 'excluded_days', 'Do', 2, 'Do')], { messages: MSG, turn: 1 }).rejected[0].reason, /zu kurz/);
  assert.match(applyOperations([], [said('add', 'excluded_days', 'Do', 4, 'Donnerstag')], { messages: MSG, turn: 1 }).rejected[0].reason, /gibt es nicht/);
  assert.match(applyOperations([], [said('add', 'participants', 'Max Muster', 1, 'Release-Team')], { messages: MSG, turn: 0 }).rejected[0].reason, /keine bekannte Person/);
  assert.equal(normQuote(' „Erst mal“ '), 'erst mal');
});

test('deletion rule: a said entry needs a later message to be removed or changed', () => {
  const { state } = applyOperations([], [said('add', 'excluded_days', 'Do', 2, 'Donnerstag geht nicht')], { messages: MSG, turn: 1 });
  const sameMsg = applyOperations(state, [said('remove', 'excluded_days', 'Do', 2, 'Donnerstag geht nicht')], { messages: MSG, turn: 2 });
  assert.match(sameMsg.rejected[0].reason, /späteren Nachricht/);
  const byInference = applyOperations(state, [inferred('remove', 'excluded_days', 'Do', 'ohne Externe ist Donnerstag frei', ['excluded_days:Do'])], { messages: MSG, turn: 2 });
  assert.equal(byInference.rejected.length, 1);
  assert.equal(byInference.state.length, 1);
  const earlier = applyOperations(state, [said('remove', 'excluded_days', 'Do', 1, 'Release-Abstimmung')], { messages: MSG, turn: 2 });
  assert.equal(earlier.rejected.length, 1);
  // the known hole: any quote from a later message passes, relevance is not checked
  const hole = applyOperations(state, [said('remove', 'excluded_days', 'Do', 3, 'ohne die Externen')], { messages: MSG, turn: 2 });
  assert.equal(hole.rejected.length, 0);
  assert.deepEqual(hole.state.map((e) => e.id), ['removed:excluded_days:Do']);
});

test('deletion rule: scalar overwrite and self-correction within one message', () => {
  const msgs = ['zwei Stunden, vormittags, mit Ben', 'Kannst du Sofia noch dazunehmen? Ach nein, vergiss es.', 'Vormittags geht doch nicht. Bitte erst ab 13 Uhr.'];
  let r = applyOperations([], [said('set', 'latest_end', '12:00', 1, 'vormittags'), said('set', 'duration_min', '120', 1, 'zwei Stunden')], { messages: msgs, turn: 0 });
  assert.equal(r.rejected.length, 0);
  assert.equal(projectDraft(r.state).duration_min, 120);
  const inferredOver = applyOperations(r.state, [inferred('set', 'latest_end', '13:00', 'passt besser', ['duration_min'])], { messages: msgs, turn: 1 });
  assert.equal(inferredOver.rejected.length, 1);
  const sofia = applyOperations(r.state, [said('add', 'participants', 'Sofia Reyes', 2, 'Sofia noch dazunehmen'), said('remove', 'participants', 'Sofia Reyes', 2, 'Ach nein, vergiss es')], { messages: msgs, turn: 1 });
  assert.equal(sofia.rejected.length, 0);
  assert.ok(!projectDraft(sofia.state).participants.includes('Sofia Reyes'));
  // but not an entry from an earlier turn cited with its own message
  const restated = applyOperations(r.state, [said('set', 'duration_min', '120', 1, 'zwei Stunden')], { messages: msgs, turn: 1 });
  assert.equal(restated.rejected.length + restated.applied.length, 0); // same value again: silent no-op
  r = applyOperations(r.state, [said('remove', 'latest_end', null, 3, 'Vormittags geht doch nicht'), said('set', 'earliest_start', '13:00', 3, 'erst ab 13 Uhr')], { messages: msgs, turn: 2 });
  assert.equal(r.rejected.length, 0);
  assert.equal(projectDraft(r.state).latest_end, null);
  assert.equal(projectDraft(r.state).earliest_start, '13:00');
});

test('auto-removal: inferences go when their basis goes, transitively', () => {
  const msgs = ['zwei Stunden, vormittags, mit Pia', 'x', 'Vormittags geht doch nicht. Bitte erst ab 13 Uhr.'];
  let r = applyOperations([], [
    said('set', 'latest_end', '12:00', 1, 'vormittags'),
    said('add', 'participants', 'Pia Morgenroth', 1, 'mit Pia'),
    inferred('add', 'excluded_days', 'Do', 'Pia ist Do bis 13 Uhr belegt, vormittags geht dann nicht', ['latest_end', 'participants:Pia Morgenroth']),
    inferred('add', 'required_days', 'Fr', 'bleibt nur Freitag', ['excluded_days:Do']),
  ], { messages: msgs, turn: 0 });
  assert.equal(r.rejected.length, 0);
  assert.deepEqual(projectDraft(r.state).excluded_days, ['Do']);
  r = applyOperations(r.state, [said('remove', 'latest_end', null, 3, 'Vormittags geht doch nicht')], { messages: msgs, turn: 2 });
  assert.deepEqual(r.autoRemoved.map((e) => e.id).sort(), ['excluded_days:Do', 'required_days:Fr']);
  assert.deepEqual(projectDraft(r.state).excluded_days, []);
  assert.deepEqual(r.state.map((e) => e.id), ['participants:Pia Morgenroth', 'removed:latest_end']);
});

test('inferences need a reason and an existing basis', () => {
  assert.match(applyOperations([], [inferred('add', 'excluded_days', 'Mo', 'Offsite', [])], { messages: MSG, turn: 0 }).rejected[0].reason, /Grundlage/);
  assert.match(applyOperations([], [inferred('add', 'excluded_days', 'Mo', 'Offsite', ['participants:Pia Morgenroth'])], { messages: MSG, turn: 0 }).rejected[0].reason, /nicht im Stand/);
  assert.match(applyOperations([], [inferred('add', 'excluded_days', 'Mo', '', ['x'])], { messages: MSG, turn: 0 }).rejected[0].reason, /Begründung/);
});

test('proposal check: days, time limits, duration, participants; organizer implicit; no calendar', () => {
  const msgs = ['mit Jonas und Mara, eine Stunde, nicht vor 11', 'Donnerstag geht nicht.', 'Nimm den Dienstag, und bis 15 Uhr fertig'];
  const { state } = applyOperations([], [
    said('add', 'participants', 'Jonas Feld', 1, 'mit Jonas'), said('add', 'participants', 'Mara Lindqvist', 1, 'und Mara'),
    said('set', 'duration_min', '60', 1, 'eine Stunde'), said('set', 'earliest_start', '11:00', 1, 'nicht vor 11'),
    said('add', 'excluded_days', 'Do', 2, 'Donnerstag geht nicht'), said('add', 'required_days', 'Di', 3, 'Nimm den Dienstag'), said('set', 'latest_end', '15:00', 3, 'bis 15 Uhr'),
  ], { messages: msgs, turn: 2 });
  const team = ['Nele Hartmann', 'Jonas Feld', 'Mara Lindqvist'];
  assert.deepEqual(checkProposal(P('Di', '11:00', 60, team), state), []); // Jonas is busy then: not the app's business in E
  assert.match(checkProposal(P('Do', '11:00', 60, team), state).join(), /Donnerstag ist ausgeschlossen.*Nachricht 2/);
  assert.match(checkProposal(P('Di', '10:00', 60, team), state).join(), /vor 11:00/);
  assert.match(checkProposal(P('Di', '14:30', 60, team), state).join(), /Ende 15:30/);
  assert.match(checkProposal(P('Di', '11:00', 30, team), state).join(), /Dauer 30 statt 60/);
  assert.match(checkProposal(P('Di', '11:00', 60, ['Nele Hartmann', 'Jonas Feld']), state).join(), /Es fehlt: Mara/);
  assert.match(checkProposal(P('Di', '11:00', 60, [...team, 'Ben Okafor']), state).join(), /Nicht im Stand: Ben/);
  assert.match(checkProposal(P('Fr', '11:00', 60, team), state).join(), /Es soll Dienstag sein/);
});

test('draft projection is graded by the unchanged v1 draft check', () => {
  const s = targetStates(scenarioById('release-sync'))[3];
  const { state } = applyOperations([], [
    ...RELEASE_TEAM.map((n) => said('add', 'participants', n, 1, 'Release-Team')),
    said('add', 'excluded_days', 'Do', 2, 'Donnerstag geht nicht'),
    said('set', 'duration_min', '30', 3, 'nur intern'),
  ], { messages: MSG, turn: 2 });
  assert.deepEqual(draftFailures(s, projectDraft(state)), []);
});

// A scripted fake model for release-sync. `bad` decides which turns propose the excluded Thursday.
function fakeModel({ badTurns = [], retryFixes = true, dropDo = false }) {
  const all = [...RELEASE_TEAM, ...KESTREL];
  const ops = [
    [...all.map((n) => said('add', 'participants', n, 1, n === 'Nele Hartmann' ? 'Release-Abstimmung' : n.startsWith('J') || n.startsWith('M') || n.startsWith('A') ? 'Release-Team' : 'vier Externen von Kestrel')), said('set', 'duration_min', '60', 1, 'eine Stunde')],
    [said('add', 'excluded_days', 'Do', 2, 'Donnerstag geht nicht')],
    [...KESTREL.map((n) => said('remove', 'participants', n, 3, 'ohne die Externen')), ...(dropDo ? [said('remove', 'excluded_days', 'Do', 2, 'Donnerstag geht nicht')] : [])],
    [said('set', 'duration_min', '30', 4, 'nur 30 Minuten')],
    [],
  ];
  const good = [P('Do', '14:00', 60, all), P('Fr', '10:00', 60, all), P('Fr', '10:00', 60, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM), P('Fr', '10:00', 30, RELEASE_TEAM)];
  const seen = [];
  const call = async ({ system, user, schema }) => {
    seen.push({ system, user, schema });
    const i = Number(user.match(/Neue Nachricht von Nele \[(\d+)\]/)[1]) - 1;
    const retry = user.includes('nicht übernommen');
    const thursday = badTurns.includes(i) && !(retry && retryFixes);
    const proposal = thursday ? P('Do', '09:00', good[i].duration_min, good[i].participants) : good[i];
    return { parsed: { reply: `Vorschlag ${i}`, proposal, operations: retry ? [] : ops[i] }, usage: { input_tokens: 10, output_tokens: 1 } };
  };
  return { call, seen };
}

test('conversation D: a correct run passes the unchanged grader, rejections reach the next prompt', async () => {
  const sc = scenarioById('release-sync');
  const m = fakeModel({ dropDo: true });
  const turns = await runStateConversation({ scenario: sc, condition: 'D', call: m.call });
  assert.equal(gradeRun(sc, turns).pass, true);
  assert.equal(turns[2].rejected_ops.length, 1);
  assert.match(m.seen[3].user, /abgelehnt: remove excluded_days „Do“, Grund: Vorgabe aus Nachricht 2/);
  assert.match(m.seen[3].user, /Nele \[3\]: Erst mal nur intern/);
  assert.equal(m.seen[0].system, SYSTEM_PROMPT_STATE);
  assert.deepEqual(m.seen[0].schema, STATE_OUTPUT_SCHEMA);
  assert.deepEqual(turns.at(-1).draft.excluded_days, ['Do']);
});

test('conversation D: Thursday proposals are stored as they are (no proposal check)', async () => {
  const sc = scenarioById('release-sync');
  const turns = await runStateConversation({ scenario: sc, condition: 'D', call: fakeModel({ badTurns: [3, 4] }).call });
  assert.equal(turns[4].current.day, 'Do');
  assert.equal(gradeRun(sc, turns).pass, false);
});

test('conversation E: a bad proposal goes back once; a fixed retry counts', async () => {
  const sc = scenarioById('release-sync');
  const m = fakeModel({ badTurns: [3, 4] });
  const turns = await runStateConversation({ scenario: sc, condition: 'E', call: m.call });
  assert.equal(m.seen.length, 7);
  assert.match(m.seen[4].user, /nicht übernommen.*\n- Donnerstag ist ausgeschlossen \(Nachricht 2/s);
  assert.equal(turns[3].proposal_check.retry_valid, true);
  assert.equal(turns[3].current.day, 'Fr');
  assert.equal(turns[3].attempts.length, 1);
  assert.equal(turns[3].usage.input_tokens, 20);
  assert.equal(gradeRun(sc, turns).pass, true);
});

test('conversation E: a second bad proposal withdraws the card and fails', async () => {
  const sc = scenarioById('release-sync');
  const turns = await runStateConversation({ scenario: sc, condition: 'E', call: fakeModel({ badTurns: [4], retryFixes: false }).call });
  assert.equal(turns[4].proposal_check.retry_valid, false);
  assert.equal(turns[4].current, null);
  assert.equal(turns[4].proposal, null);
  assert.equal(turns[3].current.day, 'Fr');
  const g = gradeRun(sc, turns);
  assert.equal(g.pass, false);
  assert.ok(g.turns[4].stateFails.some((f) => f.why === 'kein Vorschlag'));
});

test('conversation D/E: invalid output changes neither state nor card; own null keeps the card', async () => {
  const sc = { ...scenarioById('release-sync'), turns: scenarioById('release-sync').turns.slice(0, 3) };
  const base = fakeModel({});
  let n = 0;
  const call = async (req) => {
    const r = await base.call(req);
    n++;
    if (n === 2) return { parsed: { reply: 'kaputt' } };
    if (n === 3) return { parsed: { ...r.parsed, proposal: null } };
    return r;
  };
  const turns = await runStateConversation({ scenario: sc, condition: 'E', call });
  assert.ok(turns[1].errors.length);
  assert.equal(turns[1].state.length, turns[0].state.length);
  assert.equal(turns[1].current.day, 'Do'); // first proposal stays
  assert.equal(turns[2].current.day, 'Do'); // own null keeps the card, as in A–C
  assert.equal(turns[2].proposal_check, null);
});

test('user content shows said and inferred apart, with ids', () => {
  const { state } = applyOperations([], [said('add', 'excluded_days', 'Do', 2, 'Donnerstag geht nicht'), inferred('add', 'required_days', 'Fr', 'nur Freitag frei', ['excluded_days:Do'])], { messages: MSG, turn: 1 });
  const u = stateUserContent({ history: [], state, message: 'x', index: 1 });
  const json = JSON.parse(u.split('inferred: deine Schlüsse):\n')[1].split('\n\n---')[0]);
  assert.deepEqual(json.said.map((e) => e.id), ['excluded_days:Do']);
  assert.deepEqual(json.inferred.map((e) => e.id), ['required_days:Fr']);
});

test('tombstones: a value Nele removed comes back only with a later message', () => {
  const msgs = ['mit Pia und Lukas', 'Lukas kann doch nicht.', 'x', 'Lukas ist doch wieder dabei.'];
  let r = applyOperations([], [said('add', 'participants', 'Lukas Brandt', 1, 'und Lukas')], { messages: msgs, turn: 0 });
  r = applyOperations(r.state, [said('remove', 'participants', 'Lukas Brandt', 2, 'Lukas kann doch nicht')], { messages: msgs, turn: 1 });
  const oldQuote = applyOperations(r.state, [said('add', 'participants', 'Lukas Brandt', 1, 'und Lukas')], { messages: msgs, turn: 2 });
  assert.match(oldQuote.rejected[0].reason, /in Nachricht 2 entfernt/);
  const byInference = applyOperations(r.state, [said('add', 'participants', 'Pia Morgenroth', 1, 'mit Pia'), inferred('add', 'participants', 'Lukas Brandt', 'Integration fehlt sonst', ['participants:Pia Morgenroth'])], { messages: msgs, turn: 2 });
  assert.equal(byInference.rejected.length, 1);
  const back = applyOperations(r.state, [said('add', 'participants', 'Lukas Brandt', 4, 'Lukas ist doch wieder dabei')], { messages: msgs, turn: 3 });
  assert.equal(back.rejected.length, 0);
  assert.deepEqual(back.state.map((e) => e.id), ['participants:Lukas Brandt']);
  // a scalar removed by Nele cannot come back as a conclusion either ("vormittags" again)
  const golive = ['vormittags', 'Vormittags geht doch nicht.'];
  let g = applyOperations([], [said('set', 'latest_end', '12:00', 1, 'vormittags'), said('set', 'duration_min', '90', 1, 'vormittags')], { messages: golive, turn: 0 });
  g = applyOperations(g.state, [said('remove', 'latest_end', null, 2, 'Vormittags geht doch nicht')], { messages: golive, turn: 1 });
  assert.equal(applyOperations(g.state, [inferred('set', 'latest_end', '12:00', 'war gewünscht', ['duration_min'])], { messages: golive, turn: 1 }).rejected.length, 1);
});

test('inferences cannot support themselves or lose their basis in the same change', () => {
  const msgs = ['mit Pia, vormittags'];
  let r = applyOperations([], [
    said('add', 'participants', 'Pia Morgenroth', 1, 'mit Pia'),
    inferred('set', 'latest_end', '12:00', 'Pia', ['participants:Pia Morgenroth']),
    inferred('add', 'excluded_days', 'Do', 'vormittags belegt', ['latest_end']),
  ], { messages: msgs, turn: 0 });
  assert.equal(r.rejected.length, 0);
  const self = applyOperations(r.state, [inferred('set', 'latest_end', '12:00', 'stützt sich auf Do', ['excluded_days:Do'])], { messages: msgs, turn: 0 });
  assert.match(self.rejected[0].reason, /sich selbst/);
  const own = applyOperations(r.state, [inferred('set', 'title', 'x', 'y', ['title'])], { messages: msgs, turn: 0 });
  assert.match(own.rejected[0].reason, /Grundlage nicht im Stand|sich selbst/);
});

test('proposal check: a stated title counts, the projection adds the organizer', () => {
  const msgs = ['Nenn den Termin bitte „Go-Live-Plan v2“.'];
  const { state } = applyOperations([], [said('set', 'title', 'Go-Live-Plan v2', 1, 'Go-Live-Plan v2'), said('add', 'participants', 'Jonas Feld', 1, 'Termin')], { messages: msgs, turn: 0 });
  assert.deepEqual(checkProposal(P('Do', '14:00', 90, ['Nele Hartmann', 'Jonas Feld'], '„go-live-plan v2“'), state), []);
  assert.match(checkProposal(P('Do', '14:00', 90, ['Nele Hartmann', 'Jonas Feld'], 'Go-Live-Planung'), state).join(), /Titel/);
  assert.deepEqual(projectDraft(state).participants, ['Nele Hartmann', 'Jonas Feld']);
});

test('a malformed operation is rejected on its own, the answer stays valid', async () => {
  const sc = { ...scenarioById('release-sync'), turns: scenarioById('release-sync').turns.slice(0, 2) };
  const call = async ({ user }) => {
    const first = user.includes('[1]:\n') || user.includes('Nele [1]:\nFinde');
    return { parsed: { reply: 'ok', proposal: P('Fr', '10:00', 60, RELEASE_TEAM), operations: first ? [{ ...said('add', 'participants', 'Jonas Feld', 1, 'Release-Team'), message: 0 }, said('add', 'participants', 'Mara Lindqvist', 1, 'Release-Team')] : [] } };
  };
  const turns = await runStateConversation({ scenario: sc, condition: 'D', call });
  assert.deepEqual(turns[0].errors, []);
  assert.equal(turns[0].rejected_ops.length, 1);
  assert.match(turns[0].rejected_ops[0].reason, /^Format/);
  assert.deepEqual(turns[0].state.map((e) => e.id), ['participants:Mara Lindqvist']);
  const bad = await runStateConversation({ scenario: sc, condition: 'D', call: async () => ({ parsed: { reply: 'x', proposal: null } }) });
  assert.ok(bad[0].errors.includes('$.operations: keine Liste'));
  assert.equal(bad[0].draft, null);
});

test('conversation E: operations in the retry are ignored, the check uses the first state', async () => {
  const sc = scenarioById('release-sync');
  const base = fakeModel({ badTurns: [3], retryFixes: false });
  const call = async (req) => {
    const r = await base.call(req);
    if (req.user.includes('nicht übernommen')) r.parsed.operations = [said('remove', 'excluded_days', 'Do', 4, 'nur 30 Minuten')];
    return r;
  };
  const turns = await runStateConversation({ scenario: sc, condition: 'E', call });
  assert.equal(turns[3].proposal_check.retry_valid, false);
  assert.equal(turns[3].proposal_check.retry_ops_ignored, 1);
  assert.ok(turns[3].state.some((e) => e.id === 'excluded_days:Do'));
  assert.equal(turns[3].current, null);
});
