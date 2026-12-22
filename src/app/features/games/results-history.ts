import { GameResultsData } from '../../core/games/game.service';

// Ce que l'écran lit d'une question pour la décrire : son titre, son type et, en MCQ, la réponse attendue.
export interface QuestionFacts {
    title: string;
    type: 'MCQ' | 'SPEED';
    correctAnswer: string;
}

export interface McqCellSource {
    participant_name: string;
    answer: string | null;
    correct: boolean;
    points_earned: number;
}

export type HistoryDetail = { questionIndex: number; title: string } & { type: 'MCQ'; results: McqCellSource[] };

// Les résultats d'une partie terminée relus du hub, dans la forme que l'écran des résultats lit pour une partie jouée en direct (US-ANG-008 CA-43).
// `facts[i]` décrit `results.questions[i]` ; le hub range les questions dans l'ordre du quiz.
export function historyOf(results: GameResultsData, facts: QuestionFacts[]) {
    const nameOf = (order: number): string => results.ranking.find(entry => entry.order === order)?.name ?? '';
    return {
        ranking: results.ranking.map(({ rank, name, score, totalTimeMs }) => ({ rank, participant_name: name, cumulative_score: score, total_time_ms: totalTimeMs })),
        details: results.questions.map((question, questionIndex): HistoryDetail => ({
            questionIndex,
            title: facts[questionIndex].title,
            type: 'MCQ',
            results: question.answers.map(({ participantOrder, answer, pointsEarned }) => ({
                participant_name: nameOf(participantOrder),
                answer,
                correct: answer === facts[questionIndex].correctAnswer,
                points_earned: pointsEarned
            }))
        }))
    };
}
