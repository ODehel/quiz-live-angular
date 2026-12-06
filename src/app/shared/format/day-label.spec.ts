import { dayLabel } from './day-label';

describe('dayLabel', () => {
  // Les jours sont ceux du navigateur : on construit les dates en heure locale, pas en UTC.
  const now = new Date(2026, 11, 6, 15, 30);

  it.each([
    ['today, at the very start of the day', new Date(2026, 11, 6, 0, 0), 'aujourd\'hui'],
    ['today, at the very end of the day', new Date(2026, 11, 6, 23, 59), 'aujourd\'hui'],
    ['yesterday, at the very end of the day', new Date(2026, 11, 5, 23, 59), 'hier'],
    ['yesterday, at the very start of the day', new Date(2026, 11, 5, 0, 0), 'hier'],
    ['the day before yesterday', new Date(2026, 11, 4, 12, 0), 'le 04/12/2026'],
    ['an older day, with a single-digit month and day', new Date(2026, 0, 3, 12, 0), 'le 03/01/2026'],
    ['an older day at the end of the previous month', new Date(2026, 10, 30, 12, 0), 'le 30/11/2026'],
  ])('writes %s', (_name, date, expected) => {
    expect(dayLabel(date.toISOString(), now)).toBe(expected);
  });

  it('says "hier" over a month boundary', () => {
    expect(dayLabel(new Date(2026, 10, 30, 12, 0).toISOString(), new Date(2026, 11, 1, 9, 0))).toBe('hier');
  });
});
