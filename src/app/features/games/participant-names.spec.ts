import { participantNameProblems } from './participant-names';

describe('participantNameProblems', () => {
  it('flags an empty name as EMPTY', () => {
    expect(participantNameProblems([''])).toEqual(['EMPTY']);
  });

  it('flags nothing on a name that is filled in', () => {
    expect(participantNameProblems(['Léa'])).toEqual([null]);
  });
});
