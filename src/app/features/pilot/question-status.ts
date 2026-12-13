import { GameStatus } from '../../core/game-state/game-state.service';

// Les statuts d'une question en jeu : l'en-tête et la jauge y sont affichés (CA-51).
const QUESTION_STATUSES = ['QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'] as const satisfies readonly GameStatus[];

export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export function isQuestionStatus(status: GameStatus | null): status is QuestionStatus {
  return QUESTION_STATUSES.some(questionStatus => questionStatus === status);
}
