import { answerProblem, choiceProblems, cleanedTitle, titleProblem } from './question-fields';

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

describe('answerProblem', () => {
  it('flags an empty answer as EMPTY, and one made of white space only too', () => {
    expect([answerProblem(''), answerProblem(' \t\u00a0')]).toEqual(['EMPTY', 'EMPTY']);
  });

  it('accepts an answer of 1 and of 40 characters, and flags one of 41 as TOO_LONG', () => {
    expect([answerProblem('a'), answerProblem('a'.repeat(40)), answerProblem('a'.repeat(41))]).toEqual([null, null, 'TOO_LONG']);
  });

  it('counts the characters once the spaces around the answer are removed', () => {
    expect([answerProblem(` ${'a'.repeat(40)} `), answerProblem(` ${'a'.repeat(41)} `)]).toEqual([null, 'TOO_LONG']);
  });
});

describe('choiceProblems', () => {
  it('judges each choice like a single answer: EMPTY, TOO_LONG, or nothing', () => {
    expect(choiceProblems(['Sydney', '', 'a'.repeat(41), 'Perth'])).toEqual([null, 'EMPTY', 'TOO_LONG', null]);
  });

  it('flags every choice that another one repeats, whatever the case, so the message shows as soon as it is typed', () => {
    expect(choiceProblems(['Sydney', 'Canberra', 'sydney', 'Perth'])).toEqual(['DUPLICATE', null, 'DUPLICATE', null]);
  });

  it('compares the choices without the spaces around them', () => {
    expect(choiceProblems(['Perth', ' Perth  ', 'a', 'b'])).toEqual(['DUPLICATE', 'DUPLICATE', null, null]);
  });

  it('never calls an empty choice a DUPLICATE: one message per field, the first rule wins', () => {
    expect(choiceProblems(['', ' ', 'a', 'b'])).toEqual(['EMPTY', 'EMPTY', null, null]);
  });

  it('flags nothing on four distinct choices', () => {
    expect(choiceProblems(['Sydney', 'Canberra', 'Melbourne', 'Perth'])).toEqual([null, null, null, null]);
  });
});
