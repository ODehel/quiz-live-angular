import { GameState } from '../../core/game-state/game-state.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';

// Une ligne du classement permanent (US-ANG-008 CA-83) : rang (`null` sans classement du hub), avatar à l'initiale dans la couleur du
// buzzer (`buzzer`, CA-70), nom, score cumulé, évolution, et l'infobulle de la ligne.
export interface RankingRow {
  name: string;
  initial: string;
  buzzer: number;
  rank: number | null;
  score: number;
  tooltip: string;
}

// Les lignes du classement : avant la première correction, les participants dans leur ordre, sans rang (CA-84).
export function rankingRowsOf(state: GameState): RankingRow[] {
  return state.participants.map(participant => ({
    name: participant.name,
    initial: initialOf(participant.name),
    buzzer: participant.order,
    rank: null,
    score: participant.cumulative_score,
    tooltip: participant.name,
  }));
}

// La méta de la tête du panneau (CA-83).
export function rankingMetaOf(): string {
  return 'avant la première question';
}
