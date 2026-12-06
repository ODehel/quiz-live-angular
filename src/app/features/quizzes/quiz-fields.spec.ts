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

  it('flags as NO_CAPITAL a name that starts with a lower-case letter or a digit', () => {
    expect([nameProblem('soirée famille'), nameProblem('2e soirée')]).toEqual(['NO_CAPITAL', 'NO_CAPITAL']);
  });

  it('judges the capital on the first character left once the spaces are removed, and accepts an accented capital', () => {
    expect([nameProblem('   soirée'), nameProblem('   Soirée'), nameProblem('Étoiles')]).toEqual(['NO_CAPITAL', null, null]);
  });

  it('reports the length before the capital: one message per field, the first rule wins', () => {
    expect(nameProblem('ab')).toBe('BAD_LENGTH');
  });

  it.each(['Soirée!', 'Soirée-', "Soirée d'", 'Soirée_famille', 'Soirée/famille'])(
    'flags %j as BAD_CHARACTERS: only letters, digits, spaces, apostrophes and hyphens, and a last letter or digit',
    name => expect(nameProblem(name)).toBe('BAD_CHARACTERS'),
  );

  it.each(["Soirée d'été", 'Années 80', 'Rock-and-roll', 'Éé2', 'Abc'])('accepts %j', name => expect(nameProblem(name)).toBeNull());

  it('reports the capital before the characters: the first rule wins', () => {
    expect(nameProblem('soirée!')).toBe('NO_CAPITAL');
  });
});
