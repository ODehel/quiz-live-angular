const MAX_NAME_LENGTH = 50;

export type ParticipantNameProblem = 'EMPTY' | 'TOO_LONG';

export function participantNameProblems(names: readonly string[]): (ParticipantNameProblem | null)[] {
    return names.map(name => {
        if (name.trim() === '') return 'EMPTY';
        return name.length > MAX_NAME_LENGTH ? 'TOO_LONG' : null;
    });
}
