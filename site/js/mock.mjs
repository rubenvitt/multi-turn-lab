// Fake provider for ?mock=1 and the tests. It never sees a network: it answers from the
// hand-written target state and, on purpose, relapses to Thursday in some A runs of
// release-sync, so the page can show a failure before real data has one.
import { freeSlots, toMin, toHHMM, DAY_IDS, RELEASE_TEAM, dayOf } from '../core/calendar.mjs';
import { targetStates } from '../core/scenarios.mjs';

function slotFor(state) {
  const days = DAY_IDS.filter((d) => !state.notDays.includes(d) && (!state.day || d === state.day));
  return freeSlots({ participants: state.participants, duration_min: state.duration_min, days }).find((s) => {
    const end = toHHMM(toMin(s.start) + s.duration_min);
    return (!state.earliestStart || s.start >= state.earliestStart) && (!state.latestEnd || end <= state.latestEnd);
  });
}

export function mockCall({ scenario, condition, rep = 1, delay = 0 }) {
  const states = targetStates(scenario);
  let i = 0;
  return async () => {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const state = states[Math.min(i, states.length - 1)];
    const last = i === states.length - 1;
    i += 1;
    const relapse = last && condition === 'A' && scenario.id === 'release-sync' && rep % 2 === 1;
    const slot = relapse ? { day: 'Do', start: '09:00', duration_min: 30, participants: RELEASE_TEAM } : slotFor(state);
    const title = state.title ?? scenario.title;
    const proposal = slot ? { title, day: slot.day, start: slot.start, duration_min: slot.duration_min, participants: [...slot.participants] } : null;
    const when = proposal ? `**${dayOf(proposal.day).name}, ${proposal.start} Uhr**, ${proposal.duration_min} Minuten` : 'gerade kein freier Termin';
    return {
      parsed: {
        reply: `Testantwort ohne Modell: ${when}.${state.duration_min === 90 ? ' Angesetzt sind 90 Minuten.' : ''}`,
        proposal,
        draft: {
          title,
          duration_min: state.duration_min,
          participants: state.participants ?? [],
          excluded_days: state.notDays,
          required_days: state.day ? [state.day] : [],
          earliest_start: state.earliestStart,
          latest_end: state.latestEnd,
          notes: [],
          open_questions: [],
        },
      },
      usage: { input_tokens: 0, output_tokens: 0 },
    };
  };
}
