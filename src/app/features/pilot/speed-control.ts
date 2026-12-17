import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GameStateService, SpeedSummary } from '../../core/game-state/game-state.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { Icon } from '../../shared/ui/icon/icon';
import { armedCount } from './armed-count';
import { injectBuzzersKnown } from './buzzers-known';
import { PilotFooter } from '../../shared/ui/pilot-footer/pilot-footer';
import { QuestionBanner, QuestionLine } from './question-line';
import { rankLabel } from './rank-label';
import { SpeedAnswerPanel } from './speed-answer-panel';
import { SpeedSpotlight, Spotlight } from './speed-spotlight';

// Une fois la question close : le gagnant et ses points, ou personne (CA-68).
function winnerSpotlight(summary: SpeedSummary | null): Spotlight {
  const winner = summary?.winner;
  return winner ? { kind: 'winner', order: winner.participant_order, initial: initialOf(winner.participant_name), name: winner.participant_name, points: winner.points_earned } : { kind: 'nobody' };
}

@Component({
  selector: 'app-speed-control',
  imports: [Icon, PilotFooter, QuestionLine, SpeedAnswerPanel, SpeedSpotlight],
  templateUrl: './speed-control.html',
  styleUrl: './speed-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpeedControl {
  protected readonly gameState = inject(GameStateService);
  private readonly buzzersKnown = injectBuzzersKnown();
  // « N / M armés » du pied, comptés comme le bandeau des joueurs (CA-65, CA-69).
  protected readonly armed = computed(() =>
    armedCount(this.gameState.connectedParticipants().map(({ order }) => order), this.gameState.state().invalidatedOrders, this.buzzersKnown()),
  );
  // « premier » tant que personne n'est invalidé sur la question (choix 9 d'Olivier, CA-66, CA-67).
  protected readonly firstBuzz = computed(() => this.gameState.state().invalidatedOrders.length === 0);
  // Le bandeau de la ligne de la question (CA-76) : l'attente du buzz, le buzz reçu et son buzzeur, puis la question close.
  protected readonly banner = computed((): QuestionBanner | null => {
    const { currentBuzzer } = this.gameState.state();
    switch (this.gameState.status()) {
      case 'QUESTION_OPEN':
        return { text: this.firstBuzz() ? 'En attente du buzz' : 'En attente d\'un buzz', tone: 'vivid' };
      case 'QUESTION_BUZZED':
        return { text: currentBuzzer === null ? 'Buzz reçu' : `Buzz reçu · ${currentBuzzer.name}`, tone: 'vivid' };
      case 'QUESTION_CLOSED':
        return { text: 'Question close', tone: 'done' };
      default:
        return null;
    }
  });
  // Le buzzeur, avec son rang et son score lus du bandeau (CA-64, CA-67), puis le gagnant (CA-68) ; rien tant qu'on peut buzzer.
  protected readonly spotlight = computed((): Spotlight | null => {
    const { participants, currentBuzzer, lastSummarySpeed } = this.gameState.state();
    const status = this.gameState.status();
    if (status === 'QUESTION_CLOSED') return winnerSpotlight(lastSummarySpeed);
    if (status !== 'QUESTION_BUZZED' || currentBuzzer === null) return null;
    const participant = participants.find(({ order }) => order === currentBuzzer.order);
    return {
      kind: 'buzz',
      order: currentBuzzer.order,
      eyebrow: this.firstBuzz() ? 'A buzzé en premier' : 'A buzzé',
      initial: initialOf(currentBuzzer.name),
      name: currentBuzzer.name,
      rank: rankLabel(participant?.rank),
      score: participant?.cumulative_score ?? 0,
      gain: this.points(),
    };
  });
  readonly waiting = input(false);
  // Les points de la question, lus par `Play` (CA-53) : `null` tant qu'ils sont inconnus, le gain potentiel est alors absent (CA-67).
  readonly points = input<number | null>(null);
  // La réponse attendue, chargée en arrière-plan par `Play` : `null` tant qu'elle est inconnue (chargement ou échec).
  readonly expectedAnswer = input<string | null>(null);
  readonly validateAnswer = output();
  readonly invalidateAnswer = output();
  readonly triggerNext = output();
}
