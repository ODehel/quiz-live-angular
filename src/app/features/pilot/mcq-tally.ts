import { McqSummary } from '../../core/game-state/game-state.service';

// Le décompte d'une MCQ corrigée (`results` de `question_result_summary`) : les justes, les faux et les joueurs sans vote (`answer` à `null`),
// lu par les statistiques de la correction (CA-75, valeurs du CA-60) et le compteur de la table (CA-77).
export function tallyOf(results: McqSummary['results']): { right: number; wrong: number; silent: number } {
  const right = results.filter(({ correct }) => correct).length;
  const silent = results.filter(({ answer }) => answer === null).length;
  return { right, wrong: results.length - right - silent, silent };
}
