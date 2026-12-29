import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Icon } from '../../shared/ui/icon/icon';
import { armedCount } from './armed-count';
import { injectBuzzersKnown } from './buzzers-known';
import { PilotFooter } from '../../shared/ui/pilot-footer/pilot-footer';
import { QuestionBanner, QuestionLine, SPEED_BUZZED_BANNER, SPEED_WAITING_BANNER } from '../../shared/ui/question-line/question-line';
import { SpeedAnswer, SpeedStep } from '../../shared/ui/speed-answer/speed-answer';

@Component({
  selector: 'app-speed-control',
  imports: [Icon, PilotFooter, QuestionLine, SpeedAnswer],
  templateUrl: './speed-control.html',
  styleUrl: './speed-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpeedControl {
  protected readonly gameState = inject(GameStateService);
  private readonly buzzersKnown = injectBuzzersKnown();
  // « N / M armés » du pied (CA-69), comptés comme les « N / M prêts » de la table (CA-77).
  protected readonly armed = computed(() =>
    armedCount(this.gameState.connectedParticipants().map(({ order }) => order), this.gameState.state().invalidatedOrders, this.buzzersKnown()),
  );
  // « du buzz » tant que personne n'est invalidé sur la question, « d'un buzz » ensuite (CA-76).
  protected readonly firstBuzz = computed(() => this.gameState.state().invalidatedOrders.length === 0);
  // Le bandeau de la ligne de la question (CA-76) : l'attente du buzz, le buzz reçu et son buzzeur, puis la question close.
  protected readonly banner = computed((): QuestionBanner | null => {
    const { currentBuzzer } = this.gameState.state();
    switch (this.gameState.status()) {
      case 'QUESTION_OPEN':
        return this.firstBuzz() ? SPEED_WAITING_BANNER : { text: 'En attente d\'un buzz', tone: 'vivid' };
      case 'QUESTION_BUZZED':
        return currentBuzzer === null ? SPEED_BUZZED_BANNER : { ...SPEED_BUZZED_BANNER, text: `${SPEED_BUZZED_BANNER.text} · ${currentBuzzer.name}` };
      case 'QUESTION_CLOSED':
        return { text: 'Question close', tone: 'done' };
      default:
        return null;
    }
  });
  // Ce que montre la carte de la réponse attendue (CA-24, CA-76).
  protected readonly step = computed((): SpeedStep => {
    switch (this.gameState.status()) {
      case 'QUESTION_OPEN':
        return 'waiting';
      case 'QUESTION_BUZZED':
        return 'buzzed';
      default:
        return 'closed';
    }
  });
  readonly waiting = input(false);
  // La réponse attendue, chargée en arrière-plan par `Play` : `null` tant qu'elle est inconnue (chargement ou échec).
  readonly expectedAnswer = input<string | null>(null);
  readonly validateAnswer = output();
  readonly invalidateAnswer = output();
  readonly triggerNext = output();
}
