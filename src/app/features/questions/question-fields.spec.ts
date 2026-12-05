import { cleanedTitle, titleProblem } from './question-fields';

describe('cleanedTitle', () => {
  it('removes the spaces around the title and folds the runs of white space inside it into one space', () => {
    expect(cleanedTitle('  Quelle   est\t la\n capitale ?  ')).toBe('Quelle est la capitale ?');
  });
});

describe('titleProblem', () => {
  const ten = 'Abcdefghij';

  it('accepts a title of 10 characters, and flags one of 9 as TOO_SHORT', () => {
    expect([titleProblem(ten), titleProblem('Abcdefghi')]).toEqual([null, 'TOO_SHORT']);
  });

  it('accepts a title of 250 characters, and flags one of 251 as TOO_LONG', () => {
    expect([titleProblem(`A${'a'.repeat(249)}`), titleProblem(`A${'a'.repeat(250)}`)]).toEqual([null, 'TOO_LONG']);
  });

  it('counts the characters of the cleaned title, the way the hub does', () => {
    expect(titleProblem(`  A${' '.repeat(5)}bcdefgh  `)).toBe('TOO_SHORT');
    expect(titleProblem(`  A${' '.repeat(5)}bcdefghi  `)).toBeNull();
  });

  it('flags as NO_CAPITAL a title that starts with a lower-case letter', () => {
    expect(titleProblem('quelle est la capitale ?')).toBe('NO_CAPITAL');
  });

  it('judges the capital on the first character left once the spaces are removed', () => {
    expect(titleProblem('   quelle est la capitale ?')).toBe('NO_CAPITAL');
    expect(titleProblem('   Quelle est la capitale ?')).toBeNull();
  });

  it('accepts an accented capital', () => {
    expect(titleProblem('Éteignez-vous la lumière ?')).toBeNull();
  });

  it('reports the length before the capital: one message per field, the first rule wins', () => {
    expect(titleProblem('court')).toBe('TOO_SHORT');
  });
});
