export const TITLE_MIN_LENGTH = 10;
export const TITLE_MAX_LENGTH = 250;
export const ANSWER_MAX_LENGTH = 40;

// Le domaine du hub pour la durée et les points d'une question : le formulaire les saisit, la liste les filtre.
export const TIME_LIMIT_BOUNDS = { min: 5, max: 60, step: 5 };
export const POINTS_BOUNDS = { min: 1, max: 50, step: 1 };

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

export type AnswerProblem = 'EMPTY' | 'TOO_LONG';

// La réponse d'une SPEED et chacun des choix d'une MCQ : de 1 à 40 caractères une fois les espaces retirés (CA-18, CA-22).
export function answerProblem(answer: string): AnswerProblem | null {
    const length = answer.trim().length;
    if (length === 0) return 'EMPTY';
    return length > ANSWER_MAX_LENGTH ? 'TOO_LONG' : null;
}

export type ChoiceProblem = AnswerProblem | 'DUPLICATE';

// Un doublon est signalé sur tous ses exemplaires : le message apparaît dès la saisie, quelle que soit la ligne modifiée (CA-19).
export function choiceProblems(choices: readonly string[]): (ChoiceProblem | null)[] {
    const keyOf = (choice: string) => choice.trim().toLowerCase();
    return choices.map(choice => {
        const problem = answerProblem(choice);
        if (problem !== null) return problem;
        return choices.filter(other => keyOf(other) === keyOf(choice)).length > 1 ? 'DUPLICATE' : null;
    });
}
