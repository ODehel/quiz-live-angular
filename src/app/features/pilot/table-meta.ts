import { GameState } from '../../core/game-state/game-state.service';
import { unitOf } from '../../shared/format/plural';
import { armedCount } from './armed-count';
import { Seat } from './table-seats';
import { voteCount } from './vote-count';

// Un morceau du compteur de la table, en gras ou non (`.panel-meta b` de la maquette).
export interface MetaPart {
  text: string;
  strong: boolean;
}

const bold = (text: string): MetaPart => ({ text, strong: true });
const plain = (text: string): MetaPart => ({ text, strong: false });

// Le compteur d'état de la table (CA-77) ; `null` quand il n'y en a pas : entre deux questions et au titre d'une MCQ (décision #310, point 3).
// `seats` : les tuiles de la table (`seatsOf`) ; `connected` : les ordres des participants dont le buzzer est connecté ;
// `known` : la liste des buzzers est connue (CA-13b).
export function tableMetaOf(state: GameState, seats: readonly Seat[], connected: readonly number[], known: boolean): MetaPart[] | null {
  switch (state.questionType) {
    case 'MCQ':
      return mcqMeta(state, connected, known);
    case 'SPEED':
      return speedMeta(state, seats, connected, known);
    case null:
      return null;
  }
}

// SPEED : « N / M prêts » (un invalidé n'est pas prêt, décision #310, point 4), « Nom a la main · B bloqué(s) » (B : les tuiles « Bloqué »),
// puis « Gagnant : Nom » ou « Aucun gagnant » (décision #310, point 3).
function speedMeta(state: GameState, seats: readonly Seat[], connected: readonly number[], known: boolean): MetaPart[] | null {
  const { invalidatedOrders, currentBuzzer } = state;
  switch (state.status) {
    case 'QUESTION_OPEN':
      return [bold(armedCount([...connected], invalidatedOrders, known)), plain(' prêts')];
    case 'QUESTION_BUZZED': {
      if (currentBuzzer === null) return null;
      const locked = seats.filter(({ kind }) => kind === 'locked').length;
      return [bold(currentBuzzer.name), plain(` a la main · ${locked} ${unitOf(locked, 'bloqué')}`)];
    }
    case 'QUESTION_CLOSED': {
      if (state.lastSummarySpeed === null) return null;
      const { winner } = state.lastSummarySpeed;
      return winner === null ? [plain('Aucun gagnant')] : [plain('Gagnant : '), bold(winner.participant_name)];
    }
    default:
      return null;
  }
}

function mcqMeta(state: GameState, connected: readonly number[], known: boolean): MetaPart[] | null {
  switch (state.status) {
    case 'QUESTION_OPEN':
      return [bold(voteCount(state.playerAnswers.length, connected.length, known)), plain(' ont voté')];
    case 'QUESTION_CLOSED': {
      if (state.lastSummaryMcq === null) return null;
      const { results } = state.lastSummaryMcq;
      const right = results.filter(({ correct }) => correct).length;
      const silent = results.filter(({ answer }) => answer === null).length;
      return [bold(String(right)), plain(` ${unitOf(right, 'juste')} · `), bold(String(results.length - right - silent)), plain(' faux · '), bold(String(silent)), plain(' sans vote')];
    }
    default:
      return null;
  }
}
