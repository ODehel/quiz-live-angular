import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { GameStateService, QuestionDetail } from '../../core/game-state/game-state.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { byCount, unitOf } from '../../shared/format/plural';
import { timeOf } from '../../shared/format/seconds';
import { Icon } from '../../shared/ui/icon/icon';

// Un score comme la maquette l'écrit : « 1 450 », milliers séparés à la française.
const score = new Intl.NumberFormat('fr-FR');

// Les points d'un joueur à une question jouée, lus du détail par question, rapprochés par nom comme le tableau des résultats (#278) ; 0 sans détail.
function pointsOf(detail: QuestionDetail | undefined, name: string): number {
  if (detail === undefined) return 0;
  if (detail.type === 'SPEED') return detail.winner?.participant_name === name ? detail.winner.points_earned : 0;
  return detail.results.find(result => result.participant_name === name)?.points_earned ?? 0;
}

// Le classement que le maître vient de demander, par-dessus l'écran de pilotage : il ne change pas l'état de la partie et ne se ferme que par le maître (US-ANG-008 CA-3, CA-37 à CA-39).
@Component({
  selector: 'app-ranking',
  imports: [Icon],
  templateUrl: './ranking.html',
  styleUrl: './ranking.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
})
export class Ranking {
  private readonly gameState = inject(GameStateService);
  // Le nom du quiz que `Play` a lu ; `null` tant qu'il est inconnu.
  readonly quizName = input<string | null>(null);
  // Le nombre de questions du quiz que `Play` a lu ; `null` tant qu'il est inconnu.
  readonly total = input<number | null>(null);
  protected readonly entries = computed(() => {
    const { ranking, questionDetails, questionIndex } = this.gameState.state();
    const detail = questionDetails.find(entry => entry.questionIndex === questionIndex);
    return (ranking ?? []).map(entry => {
      const points = pointsOf(detail, entry.participant_name);
      const won = points > 0;
      return {
        ...entry,
        initial: initialOf(entry.participant_name),
        score: score.format(entry.cumulative_score),
        time: timeOf(entry.total_time_ms),
        delta: won ? `+${points}` : '—',
        gain: won ? 'positive' : 'zero',
      };
    });
  });

  // « les N joueurs », « le joueur » pour un seul, par la règle du singulier partagée (#273, 5).
  protected readonly players = computed(() => {
    const count = this.entries().length;
    return { verb: byCount(count, 'est', 'sont'), who: byCount(count, 'le joueur', `les ${count} joueurs`) };
  });

  // Les questions jouées : la dernière posée est `questionIndex` (gardé en `QUESTION_CLOSED` et en `OPEN` après « Question suivante », #278).
  protected readonly progress = computed(() => {
    const { questionIndex } = this.gameState.state();
    const played = questionIndex === null ? 0 : questionIndex + 1;
    const question = `Q.${played}`;
    const questions = `Après ${played} ${unitOf(played, 'question')}`;
    const total = this.total();
    // Total inconnu : ni « sur M » ni questions restantes (choix d'Olivier, #278).
    if (total === null) return { question, played: questions, remaining: null };
    const remaining = total - played;
    return {
      question,
      played: `${questions} sur ${total}`,
      remaining: `${remaining} ${unitOf(remaining, 'question')} ${unitOf(remaining, 'restante')}`,
    };
  });

  protected close(): void {
    this.gameState.dismissRanking();
  }
}
