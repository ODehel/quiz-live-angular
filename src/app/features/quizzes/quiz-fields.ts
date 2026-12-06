// Le nom tel que le hub le compte : sans espaces autour, chaque suite de blancs réduite à une espace (US-ANG-011 CA-13).
export function cleanedName(name: string): string {
    return name.trim().replace(/\s+/g, ' ');
}

export const NAME_MIN_LENGTH = 3;
export const NAME_MAX_LENGTH = 40;

export type NameProblem = 'BAD_LENGTH' | 'NO_CAPITAL';

export function nameProblem(name: string): NameProblem | null {
    const cleaned = cleanedName(name);
    if (cleaned.length < NAME_MIN_LENGTH || cleaned.length > NAME_MAX_LENGTH) return 'BAD_LENGTH';
    return /^\p{Lu}/u.test(cleaned) ? null : 'NO_CAPITAL';
}
