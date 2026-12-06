import { cleanedName, nameProblem } from './quiz-fields';

describe('cleanedName', () => {
  it('removes the spaces around the name and folds the runs of white space inside it into one space (CA-13)', () => {
    expect(cleanedName('  Soirée   famille ')).toBe('Soirée famille');
  });
});

describe('nameProblem', () => {
  it('accepts a name of 3 characters, and flags one of 2 as BAD_LENGTH (CA-14)', () => {
    expect([nameProblem('Abc'), nameProblem('Ab')]).toEqual([null, 'BAD_LENGTH']);
  });

  it('accepts a name of 40 characters, and flags one of 41 as BAD_LENGTH', () => {
    expect([nameProblem(`A${'a'.repeat(39)}`), nameProblem(`A${'a'.repeat(40)}`)]).toEqual([null, 'BAD_LENGTH']);
  });

  it('counts the characters of the cleaned name, the way the hub does', () => {
    expect(nameProblem(' A    ')).toBe('BAD_LENGTH');
    expect(nameProblem(`Abc${' '.repeat(50)}`)).toBeNull();
  });
});
