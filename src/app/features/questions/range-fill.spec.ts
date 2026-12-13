import { rangeFill } from './range-fill';

describe('rangeFill', () => {
  it.each([
    [1, { min: 1, max: 5 }],
    [5, { min: 5, max: 60 }],
  ])('leaves the track empty at the minimum (%i)', (value, bounds) => {
    expect(rangeFill(value, bounds)).toBe(0);
  });
});
