// Le nom tel que le hub le compte : sans espaces autour, chaque suite de blancs réduite à une espace (US-ANG-011 CA-13).
export function cleanedName(name: string): string {
    return name.trim().replace(/\s+/g, ' ');
}

// Le minimum du hub : un quiz compte au moins dix questions, sans maximum (US-ANG-011 CA-10).
export const MIN_QUESTIONS = 10;

export const NAME_MIN_LENGTH = 3;
export const NAME_MAX_LENGTH = 40;

// Le nom du hub (US-008 CA-3) : une majuscule, des lettres, chiffres, espaces, apostrophes et tirets, un dernier caractère lettre ou chiffre.
const NAME_PATTERN = /^[\p{Lu}][\p{L}\p{N} '\-]{1,38}[\p{L}\p{N}]$/u;

export type NameProblem = 'BAD_LENGTH' | 'NO_CAPITAL' | 'BAD_CHARACTERS';

export function nameProblem(name: string): NameProblem | null {
    const cleaned = cleanedName(name);
    if (cleaned.length < NAME_MIN_LENGTH || cleaned.length > NAME_MAX_LENGTH) return 'BAD_LENGTH';
    if (!/^\p{Lu}/u.test(cleaned)) return 'NO_CAPITAL';
    return NAME_PATTERN.test(cleaned) ? null : 'BAD_CHARACTERS';
}
