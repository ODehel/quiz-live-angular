import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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

  protected triggerTitle(): void {
    this.hub.send({ type: 'trigger_title' });
  }
}
