import { participantNameProblems } from './participant-names';

describe('participantNameProblems', () => {
  it('flags an empty name as EMPTY', () => {
    expect(participantNameProblems([''])).toEqual(['EMPTY']);
  });
});
