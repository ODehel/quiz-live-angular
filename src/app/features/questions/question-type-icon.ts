import { QuestionType } from '../../core/questions/question.service';

// L'icône Lucide qui accompagne le type d'une question, partout où il est tagué : liste des questions, en-tête de pilotage.
export const QUESTION_TYPE_ICONS: Readonly<Record<QuestionType, string>> = { MCQ: 'list', SPEED: 'zap' };
