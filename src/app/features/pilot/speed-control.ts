import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Icon } from '../../shared/ui/icon/icon';
import { armedCount } from './armed-count';
import { injectBuzzersKnown } from './buzzers-known';
import { PilotFooter } from '../../shared/ui/pilot-footer/pilot-footer';
import { QuestionBanner, QuestionLine } from './question-line';

@Component({
  selector: 'app-speed-control',
  imports: [Icon, PilotFooter, QuestionLine],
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
        return { text: this.firstBuzz() ? 'En attente du buzz' : 'En attente d\'un buzz', tone: 'vivid' };
      case 'QUESTION_BUZZED':
        return { text: currentBuzzer === null ? 'Buzz reçu' : `Buzz reçu · ${currentBuzzer.name}`, tone: 'vivid' };
      case 'QUESTION_CLOSED':
        return { text: 'Question close', tone: 'done' };
      default:
        return null;
    }
  });
  readonly waiting = input(false);
  // La réponse attendue, chargée en arrière-plan par `Play` : `null` tant qu'elle est inconnue (chargement ou échec).
  readonly expectedAnswer = input<string | null>(null);
  readonly validateAnswer = output();
  readonly invalidateAnswer = output();
  readonly triggerNext = output();
}
