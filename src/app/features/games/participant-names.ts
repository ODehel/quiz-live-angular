export type ParticipantNameProblem = 'EMPTY';

export function participantNameProblems(names: readonly string[]): (ParticipantNameProblem | null)[] {
    return names.map(name => (name.trim() === '' ? 'EMPTY' : null));
}
