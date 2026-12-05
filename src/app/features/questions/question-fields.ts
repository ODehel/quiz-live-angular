const TITLE_MIN_LENGTH = 10;
const TITLE_MAX_LENGTH = 250;

// Le titre tel que le hub le compte : sans espaces autour, chaque suite de blancs réduite à une espace (US-ANG-003 CA-26).
export function cleanedTitle(title: string): string {
    return title.trim().replace(/\s+/g, ' ');
}

export type TitleProblem = 'TOO_SHORT' | 'TOO_LONG' | 'NO_CAPITAL';

export function titleProblem(title: string): TitleProblem | null {
    const cleaned = cleanedTitle(title);
    if (cleaned.length < TITLE_MIN_LENGTH) return 'TOO_SHORT';
    if (cleaned.length > TITLE_MAX_LENGTH) return 'TOO_LONG';
    return /^\p{Lu}/u.test(cleaned) ? null : 'NO_CAPITAL';
}
