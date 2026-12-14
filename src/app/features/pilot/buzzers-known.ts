import { Signal, computed, inject } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';

// La liste des buzzers connectés est connue (CA-13b) : un premier `game_state_sync` reçu et la socket authentifiée. Sinon les joueurs attendus
// s'écrivent « — ». Même règle que le lobby (décision #264) : `isConnected` et non `isDisconnected`, qui ne couvre que les causes permanentes.
export function injectBuzzersKnown(): Signal<boolean> {
  const gameState = inject(GameStateService);
  const webSocket = inject(WebSocketService);
  return computed(() => gameState.buzzersKnown() && webSocket.isConnected());
}
