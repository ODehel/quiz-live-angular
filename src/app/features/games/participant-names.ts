const MAX_NAME_LENGTH = 50;

export type ParticipantNameProblem = 'EMPTY' | 'TOO_LONG';

export function participantNameProblems(names: readonly string[]): (ParticipantNameProblem | null)[] {
    return names.map(name => {
        const cleaned = name.trim();
        if (cleaned === '') return 'EMPTY';
        return cleaned.length > MAX_NAME_LENGTH ? 'TOO_LONG' : null;
    });
}
