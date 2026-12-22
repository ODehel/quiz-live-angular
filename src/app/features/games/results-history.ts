import { GameResultsData } from '../../core/games/game.service';

// Les résultats d'une partie terminée relus du hub, dans la forme que l'écran des résultats lit pour une partie jouée en direct (US-ANG-008 CA-43).
export function historyOf(results: GameResultsData, _questions: unknown[]) {
    return {
        ranking: results.ranking.map(({ rank, name, score, totalTimeMs }) => ({ rank, participant_name: name, cumulative_score: score, total_time_ms: totalTimeMs })),
    };
}
