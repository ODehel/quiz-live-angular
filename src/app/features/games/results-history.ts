import { GameResultsData } from '../../core/games/game.service';
import { CHOICE_LETTERS } from '../../shared/domain/choice-letters/choice-letters';

// Ce que l'écran lit d'une question pour la décrire : son titre, son type et, en MCQ, ses propositions et la réponse attendue.
export interface QuestionFacts {
    title: string;
    type: 'MCQ' | 'SPEED';
    // Les quatre propositions d'une MCQ : le hub range la lettre choisie, la bonne réponse se dit par son texte.
    choices?: [string, string, string, string];
    correctAnswer: string;
}

export interface McqCellSource {
    participant_name: string;
    answer: string | null;
    correct: boolean;
    points_earned: number;
}

export interface SpeedWinnerSource {
    participant_name: string;
    points_earned: number;
}

export type HistoryDetail = { questionIndex: number; title: string }
    & ({ type: 'MCQ'; results: McqCellSource[] } | { type: 'SPEED'; winner: SpeedWinnerSource | null });

// La réponse que le hub range pour le gagnant d'une question SPEED (US-013 CA-6).
const SPEED_WIN = 'SPEED_WIN';

// Les résultats d'une partie terminée relus du hub, dans la forme que l'écran des résultats lit pour une partie jouée en direct (US-ANG-008 CA-43).
// `facts[i]` décrit `results.questions[i]` ; le hub range les questions dans l'ordre du quiz.
export function historyOf(results: GameResultsData, facts: QuestionFacts[]) {
    const nameOf = (order: number): string => results.ranking.find(entry => entry.order === order)?.name ?? '';
    return {
        partial: results.status === 'IN_ERROR',
        ranking: results.ranking.map(({ rank, name, score, totalTimeMs }) => ({ rank, participant_name: name, cumulative_score: score, total_time_ms: totalTimeMs })),
        details: results.questions.map((question, questionIndex): HistoryDetail => {
            const { title, type, choices, correctAnswer } = facts[questionIndex];
            const answers = question.answers.map(({ participantOrder, answer, pointsEarned }) => ({ participant_name: nameOf(participantOrder), answer, points_earned: pointsEarned }));
            if (type === 'SPEED') {
                const winner = answers.find(({ answer }) => answer === SPEED_WIN);
                return { questionIndex, title, type, winner: winner === undefined ? null : { participant_name: winner.participant_name, points_earned: winner.points_earned } };
            }
            const options: readonly string[] = choices ?? [];
            const expected = CHOICE_LETTERS[options.indexOf(correctAnswer)];
            return { questionIndex, title, type, results: answers.map(entry => ({ ...entry, correct: entry.answer === expected })) };
        })
    };
}
