import { levelDots } from './level-dots';

describe('levelDots', () => {
  it.each([
    [1, [true, false, false, false, false]],
    [3, [true, true, true, false, false]],
    [5, [true, true, true, true, true]],
  ])('fills the dots up to level %i, and leaves the others empty', (level, expected) => {
    expect(levelDots(level)).toEqual(expected);
  });
});
