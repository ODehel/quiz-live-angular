import { GameState } from '../../core/game-state/game-state.service';
import { timeOf } from '../../shared/format/seconds';
import { initialOf } from '../../shared/domain/player-avatar/initial';

// L'état d'une tuile de la table (CA-77 à CA-80).
export type SeatKind = 'neutral' | 'offline' | 'waiting' | 'voted' | 'correct' | 'wrong' | 'novote';

// Ce qu'une tuile montre selon l'état : sa ligne d'état (`null` pour une tuile neutre) et la lettre choisie en MCQ (CA-78).
interface SeatState {
  kind: SeatKind;
  status: string | null;
  badge: string | null;
}

// Une tuile de la table : le participant, son buzzer (sa couleur, CA-70) et ce qu'elle montre.
export interface Seat extends SeatState {
  order: number;
  name: string;
  initial: string;
}

const NEUTRAL: SeatState = { kind: 'neutral', status: null, badge: null };
const OFFLINE: SeatState = { kind: 'offline', status: 'Déconnecté', badge: null };

// MCQ (CA-78) : « En attente » jusqu'à sa réponse, allumée avec son temps et sa lettre ; une fois corrigée, la source est `results`.
function mcqSeat(state: GameState, order: number): SeatState {
  if (state.status === 'QUESTION_CLOSED') {
    if (state.lastSummaryMcq === null) return NEUTRAL;
    const result = state.lastSummaryMcq.results.find(({ participant_order }) => participant_order === order);
    if (result === undefined || result.answer === null) return { kind: 'novote', status: 'Pas voté', badge: null };
    return result.correct
      ? { kind: 'correct', status: `+${result.points_earned} pts · ${timeOf(result.time_ms)}`, badge: result.answer }
      : { kind: 'wrong', status: `0 pt · ${timeOf(result.time_ms)}`, badge: result.answer };
  }
  const answer = state.playerAnswers.find(({ participant_order }) => participant_order === order);
  return answer === undefined ? { kind: 'waiting', status: 'En attente', badge: null } : { kind: 'voted', status: timeOf(answer.time_ms), badge: answer.answer };
}

// Un buzzer déconnecté ou non assigné garde sa place, en pointillés, dans tous les états (CA-80, #167) ; entre deux questions, les tuiles sont neutres.
function seatStateOf(state: GameState, order: number, connected: readonly number[]): SeatState {
  if (!connected.includes(order)) return OFFLINE;
  switch (state.status) {
    case 'QUESTION_TITLE':
    case 'QUESTION_OPEN':
    case 'QUESTION_BUZZED':
    case 'QUESTION_CLOSED':
      return state.questionType === 'MCQ' ? mcqSeat(state, order) : NEUTRAL;
    default:
      return NEUTRAL;
  }
}

// Les tuiles de la table, dans l'ordre des participants. `connected` : les ordres des participants dont le buzzer est assigné et connecté.
export function seatsOf(state: GameState, connected: readonly number[]): Seat[] {
  return state.participants.map(({ order, name }) => ({ order, name, initial: initialOf(name), ...seatStateOf(state, order, connected) }));
}
