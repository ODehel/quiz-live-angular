import { rangeFill } from './range-fill';

describe('rangeFill', () => {
  it.each([
    [1, { min: 1, max: 5 }],
    [5, { min: 5, max: 60 }],
  ])('leaves the track empty at the minimum (%i)', (value, bounds) => {
    expect(rangeFill(value, bounds)).toBe(0);
  });

  it.each([
    [5, { min: 1, max: 5 }, 1],
    [60, { min: 5, max: 60 }, 1],
    [3, { min: 1, max: 5 }, 0.5],
    [30, { min: 5, max: 60 }, 25 / 55],
    [7, { min: 5, max: 60 }, 2 / 55],
  ])('fills %i in proportion between the bounds, up to the whole track at the maximum', (value, bounds, fill) => {
    expect(rangeFill(value, bounds)).toBeCloseTo(fill);
  });
});
