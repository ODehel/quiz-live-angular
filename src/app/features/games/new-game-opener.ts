import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { GameStateService } from '../../core/game-state/game-state.service';
import { ToastService } from '../../core/toast/toast.service';
import { WebSocketService } from '../../core/websocket/websocket.service';

// « Nouvelle partie » (US-ANG-002 CA-18, CA-19, CA-29 ; US-ANG-006 CA-11, CA-12 ; décision #190 H6) : en « Déconnecté », `isPiloting()` est périmé et ignoré.
// `ToastService.add()` peut refuser le toast (5 déjà affichés) : on ne s'en soucie pas, le clic ne navigue pas pour autant (DEBTS.md).
@Injectable({ providedIn: 'root' })
export class NewGameOpener {
    private readonly gameState = inject(GameStateService);
    private readonly webSocket = inject(WebSocketService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);

    open(): void {
        if (this.gameState.isPiloting() && !this.webSocket.isDisconnected()) {
            this.toast.add({ message: 'Une partie est déjà en cours', type: 'warning', duration: 4000 });
            return;
        }
        void this.router.navigate(['/games/new']);
    }
}
