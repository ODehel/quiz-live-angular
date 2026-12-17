import { GameState } from '../../core/game-state/game-state.service';
import { voteCount } from './vote-count';

// Un morceau du compteur de la table, en gras ou non (`.panel-meta b` de la maquette).
export interface MetaPart {
  text: string;
  strong: boolean;
}

const bold = (text: string): MetaPart => ({ text, strong: true });
const plain = (text: string): MetaPart => ({ text, strong: false });

// Le compteur d'état de la table (CA-77) ; `null` quand il n'y en a pas : entre deux questions et au titre d'une MCQ (décision 3 de la session).
// `connected` : les ordres des participants dont le buzzer est connecté ; `known` : la liste des buzzers est connue (CA-13b).
export function tableMetaOf(state: GameState, connected: readonly number[], known: boolean): MetaPart[] | null {
  if (state.questionType !== 'MCQ') return null;
  switch (state.status) {
    case 'QUESTION_OPEN':
      return [bold(voteCount(state.playerAnswers.length, connected.length, known)), plain(' ont voté')];
    case 'QUESTION_CLOSED': {
      if (state.lastSummaryMcq === null) return null;
      const { results } = state.lastSummaryMcq;
      const right = results.filter(({ correct }) => correct).length;
      const silent = results.filter(({ answer }) => answer === null).length;
      return [bold(String(right)), plain(' justes · '), bold(String(results.length - right - silent)), plain(' faux · '), bold(String(silent)), plain(' sans vote')];
    }
    default:
      return null;
  }
}
