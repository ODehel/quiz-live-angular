import { ChangeDetectionStrategy, Component, inject, linkedSignal } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { PlayerList } from './player-list';

@Component({
  selector: 'app-play',
  imports: [PlayerList],
  templateUrl: './play.html',
  styleUrl: './play.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Play {
  protected readonly gameState = inject(GameStateService);
  private readonly hub = inject(WebSocketService);
  // Un clic attend la réponse du hub, qui change toujours le statut ; le statut qui change remet l'attente à faux (CA-10).
  protected readonly waiting = linkedSignal({ source: this.gameState.status, computation: () => false });

  protected triggerTitle(): void {
    this.waiting.set(true);
    this.hub.send({ type: 'trigger_title' });
  }
}
