import { GameState } from '../../core/game-state/game-state.service';
import { timeOf } from '../../shared/format/seconds';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { isQuestionStatus } from '../../core/question-in-play/question-status';
import { rankLabel } from './rank-label';

// L'état d'une tuile de la table (CA-77 à CA-80).
export type SeatKind = 'neutral' | 'offline' | 'waiting' | 'voted' | 'correct' | 'wrong' | 'novote' | 'ready' | 'buzzed' | 'locked' | 'invalidated' | 'won';

// Le buzzeur mis en avant à sa place (CA-79) : rang « #N » du dernier classement (`null` avant la première correction), score cumulé,
// gain potentiel (`null` tant que les points de la question sont inconnus).
interface Spotlight {
  rank: string | null;
  score: number;
  gain: number | null;
}

// Ce qu'une tuile montre selon l'état : sa ligne d'état (`null` pour une tuile neutre ou le buzzeur), la lettre choisie en MCQ (CA-78)
// et, pour le buzzeur d'une SPEED seulement, ce qui le met en avant (CA-79).
interface SeatState {
  kind: SeatKind;
  status: string | null;
  badge: string | null;
  spotlight?: Spotlight;
}

type Participant = GameState['participants'][number];

// Une tuile de la table : le participant, son buzzer (sa couleur, CA-70) et ce qu'elle montre.
export interface Seat extends SeatState {
  order: number;
  name: string;
  initial: string;
}

const NEUTRAL: SeatState = { kind: 'neutral', status: null, badge: null };
const OFFLINE: SeatState = { kind: 'offline', status: 'Déconnecté', badge: null };
const INVALIDATED: SeatState = { kind: 'invalidated', status: 'Invalidé', badge: null };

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

// SPEED close : le gagnant a le halo vert et ses points, les autres sont neutres (CA-79).
function closedSpeedSeat(state: GameState, order: number): SeatState {
  const winner = state.lastSummarySpeed?.winner;
  return winner?.participant_order === order ? { kind: 'won', status: `+${winner.points_earned} pts`, badge: null } : NEUTRAL;
}

// SPEED (CA-79) : « Prêt » tant que personne ne tient la question ; au buzz, le buzzeur mis en avant, les autres « Bloqué » ; close, le gagnant.
// Un participant invalidé reste « Invalidé » jusqu'à la fin de la question, reprise du chrono comprise (décision #310, point 4).
function speedSeat(state: GameState, participant: Participant, points: number | null): SeatState {
  if (state.status === 'QUESTION_CLOSED') return closedSpeedSeat(state, participant.order);
  const buzzed = state.status === 'QUESTION_BUZZED';
  if (buzzed && holds(state, participant.order)) return buzzerSeat(participant, points);
  if (state.invalidatedOrders.includes(participant.order)) return INVALIDATED;
  return buzzed ? { kind: 'locked', status: 'Bloqué', badge: null } : { kind: 'ready', status: 'Prêt', badge: null };
}

// Le participant dont le buzzer tient la question (`buzz_locked`).
const holds = (state: GameState, order: number): boolean => state.currentBuzzer?.order === order;

// Le buzzeur mis en avant : rang du dernier classement, score cumulé et gain potentiel (CA-79).
const buzzerSeat = (participant: Participant, points: number | null): SeatState => ({
  kind: 'buzzed',
  status: null,
  badge: null,
  spotlight: { rank: rankLabel(participant.rank), score: participant.cumulative_score, gain: points },
});

// Un buzzer déconnecté ou non assigné garde sa place, en pointillés, dans tous les états (CA-80, #167) ; tant que la liste des buzzers est inconnue
// (`known` à faux, règle du CA-13b), aucune tuile ne l'est : chacune prend son état comme si son buzzer était connecté (CA-80, décision #310).
// Entre deux questions, les tuiles sont neutres.
function seatStateOf(state: GameState, participant: Participant, connected: readonly number[], known: boolean, points: number | null): SeatState {
  if (known && !connected.includes(participant.order)) return OFFLINE;
  if (!isQuestionStatus(state.status)) return NEUTRAL;
  switch (state.questionType) {
    case 'MCQ':
      return mcqSeat(state, participant.order);
    case 'SPEED':
      return speedSeat(state, participant, points);
    case null:
      return NEUTRAL;
  }
}

// Les tuiles de la table, dans l'ordre des participants. `connected` : les ordres des participants dont le buzzer est assigné et connecté ;
// `known` : la liste des buzzers est connue (CA-13b) ; `points` : les points de la question en cours, `null` tant qu'ils sont inconnus (CA-53).
export function seatsOf(state: GameState, connected: readonly number[], known: boolean, points: number | null): Seat[] {
  return state.participants.map(participant => ({
    order: participant.order,
    name: participant.name,
    initial: initialOf(participant.name),
    ...seatStateOf(state, participant, connected, known, points),
  }));
}
