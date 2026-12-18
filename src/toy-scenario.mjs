// Only for the technical smoke test. Not part of the measurement, deliberately unlike the real scenarios.
export const TOY = {
  id: 'toy',
  title: 'Technik-Test',
  turns: [
    {
      user: 'Ich brauche nächste Woche 30 Minuten mit Ben für einen kurzen Abgleich.',
      set: { participants: ['Nele Hartmann', 'Ben Okafor'], duration_min: 30 },
      local: [{ type: 'participants', names: ['Nele Hartmann', 'Ben Okafor'] }, { type: 'duration', value: 30 }],
    },
    { user: 'Lieber am Freitag.', set: { day: 'Fr' }, local: [{ type: 'day', value: 'Fr' }] },
  ],
  single: 'Ich brauche nächste Woche am Freitag 30 Minuten mit Ben für einen kurzen Abgleich.',
};
