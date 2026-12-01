import { ChangeDetectionStrategy, Component, inject, linkedSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GameStateService } from '../../core/game-state/game-state.service';
import { ToastService } from '../../core/toast/toast.service';
import { OutboundMessage, WebSocketService } from '../../core/websocket/websocket.service';
import { McqControl } from './mcq-control';
import { PlayerList } from './player-list';

const TOAST_DURATION = 4000;

const REFUSALS = new Map([
  ['ANSWERS_PENDING', 'Des joueurs n\'ont pas encore répondu'],
  ['INVALID_STATE', 'Cette action n\'est pas possible dans l\'état actuel de la partie'],
]);
const UNKNOWN_REFUSAL = 'Le hub a refusé la commande';

@Component({
  selector: 'app-play',
  imports: [McqControl, PlayerList],
  templateUrl: './play.html',
  styleUrl: './play.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Play {
  protected readonly gameState = inject(GameStateService);
  private readonly hub = inject(WebSocketService);
  private readonly toast = inject(ToastService);
  // Un clic attend la réponse du hub, qui change toujours le statut ; le statut qui change remet l'attente à faux (CA-10).
  protected readonly waiting = linkedSignal({ source: this.gameState.status, computation: () => false });

  constructor() {
    this.gameState.hubErrors$.pipe(takeUntilDestroyed()).subscribe(code => {
      this.waiting.set(false);
      this.toast.add({ message: REFUSALS.get(code) ?? UNKNOWN_REFUSAL, type: 'error', duration: TOAST_DURATION });
    });
  }

  protected triggerTitle(): void {
    this.send({ type: 'trigger_title' });
  }

  protected triggerChoices(): void {
    this.send({ type: 'trigger_choices' });
  }

  protected triggerCorrection(): void {
    this.send({ type: 'trigger_correction' });
  }

  protected triggerNext(): void {
    this.gameState.beginNextQuestion();
    this.send({ type: 'trigger_next_question' });
  }

  private send(message: OutboundMessage): void {
    this.waiting.set(true);
    this.hub.send(message);
  }
}
