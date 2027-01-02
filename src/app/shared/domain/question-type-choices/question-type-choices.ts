import type { QuestionType } from '../../../core/questions/question.service';

// Les trois boutons de la bascule de type, au-dessus de la liste des questions et de la banque du formulaire de quiz ; `undefined` : pas de filtre.
export const TYPE_CHOICES: { value: QuestionType | undefined; label: string }[] = [
    { value: undefined, label: 'Tous' },
    { value: 'MCQ', label: 'MCQ' },
    { value: 'SPEED', label: 'SPEED' }
];
