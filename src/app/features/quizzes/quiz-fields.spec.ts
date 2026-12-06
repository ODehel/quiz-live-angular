import { cleanedName } from './quiz-fields';

describe('cleanedName', () => {
  it('removes the spaces around the name and folds the runs of white space inside it into one space (CA-13)', () => {
    expect(cleanedName('  Soirée   famille ')).toBe('Soirée famille');
  });
});
