import { participantNameProblems } from './participant-names';

describe('participantNameProblems', () => {
  it('flags an empty name as EMPTY', () => {
    expect(participantNameProblems([''])).toEqual(['EMPTY']);
  });

  it.each([['two spaces', '  '], ['a tab and a space', '\t '], ['a non-breaking space', '\u00a0']])(
    'flags a name made of %s as EMPTY, the hub accepting it but the screen not (decision #150)',
    (_label, name) => {
      expect(participantNameProblems([name])).toEqual(['EMPTY']);
    },
  );

  it('flags a name of 51 characters as TOO_LONG', () => {
    expect(participantNameProblems(['a'.repeat(51)])).toEqual(['TOO_LONG']);
  });

  it('counts the characters once the spaces around the name are removed (decision #150)', () => {
    expect(participantNameProblems([`  ${'a'.repeat(50)}  `, `  ${'a'.repeat(51)}  `])).toEqual([null, 'TOO_LONG']);
  });

  it('flags as DUPLICATE the later of two names that differ only by their case, and not the first', () => {
    expect(participantNameProblems(['Léa', 'Tom', 'léA'])).toEqual([null, null, 'DUPLICATE']);
  });

  it('compares the names without the spaces around them, so that "Léa" and "Léa  " are one name (decision #150)', () => {
    expect(participantNameProblems(['Léa', ' Léa  '])).toEqual([null, 'DUPLICATE']);
  });

  it('never calls an empty name or a name that is too long a DUPLICATE: one message per field, the first rule wins', () => {
    const tooLong = 'a'.repeat(51);

    expect(participantNameProblems(['', ' ', tooLong, tooLong])).toEqual(['EMPTY', 'EMPTY', 'TOO_LONG', 'TOO_LONG']);
  });

  it('flags nothing on a name that is filled in', () => {
    expect(participantNameProblems(['Léa'])).toEqual([null]);
  });
});
