import { computed, inject, Injectable } from '@angular/core';
import { WebSocketService } from '../websocket/websocket.service';
import { GameStateService } from './game-state.service';

// Ce que le maître de jeu lit quand une partie en cours l'empêche d'en créer une autre (US-ANG-002 CA-18 ; US-ANG-006 CA-11, CA-12) : toasts et infobulle.
export const GAME_IN_PROGRESS_MESSAGE = 'Une partie est déjà en cours';

// La règle « partie en cours », écrite une fois (US-ANG-002 CA-21, CA-29 ; US-ANG-006 CA-11, CA-12) :
// une partie est pilotée, sauf en état « Déconnecté » où aucune partie n'est connue et où `isPiloting()` est périmé.
@Injectable({ providedIn: 'root' })
export class GameInProgress {
    private readonly gameState = inject(GameStateService);
    private readonly webSocket = inject(WebSocketService);

    readonly isActive = computed(() => this.gameState.isPiloting() && !this.webSocket.isDisconnected());
}
