import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Icon } from '../../shared/ui/icon/icon';
import { armedCount } from './armed-count';
import { PilotFooter } from './pilot-footer';

@Component({
  selector: 'app-speed-control',
  imports: [Icon, PilotFooter],
  templateUrl: './speed-control.html',
  styleUrl: './speed-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpeedControl {
  protected readonly gameState = inject(GameStateService);
  // « N / M armés » du pied, comptés comme le bandeau des joueurs (CA-65, CA-69).
  protected readonly armed = computed(() =>
    armedCount(this.gameState.connectedParticipants().map(({ order }) => order), this.gameState.state().invalidatedOrders),
  );
  // « premier » tant que personne n'est invalidé sur la question (choix 9 d'Olivier, CA-66, CA-67).
  protected readonly firstBuzz = computed(() => this.gameState.state().invalidatedOrders.length === 0);
  readonly waiting = input(false);
  // La réponse attendue, chargée en arrière-plan par `Play` : `null` tant qu'elle est inconnue (chargement ou échec).
  readonly expectedAnswer = input<string | null>(null);
  readonly validateAnswer = output();
  readonly invalidateAnswer = output();
  readonly triggerNext = output();
}
