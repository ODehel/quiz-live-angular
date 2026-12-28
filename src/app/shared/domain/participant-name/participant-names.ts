export const MIN_PARTICIPANTS = 1;
export const MAX_PARTICIPANTS = 10;
const MAX_NAME_LENGTH = 50;

export function cleanedName(name: string): string {
    return name.trim();
}

export type ParticipantNameProblem = 'EMPTY' | 'TOO_LONG' | 'DUPLICATE';

export const PARTICIPANT_NAME_MESSAGES: Record<ParticipantNameProblem, string> = {
    EMPTY: 'Le nom est obligatoire',
    TOO_LONG: '50 caractères maximum',
    DUPLICATE: 'Ce nom est déjà utilisé',
};

export function participantNameProblems(names: readonly string[]): (ParticipantNameProblem | null)[] {
    const seen = new Set<string>();
    return names.map(name => {
        const cleaned = cleanedName(name);
        if (cleaned === '') return 'EMPTY';
        if (cleaned.length > MAX_NAME_LENGTH) return 'TOO_LONG';
        const key = cleaned.toLowerCase();
        if (seen.has(key)) return 'DUPLICATE';
        seen.add(key);
        return null;
    });
}
