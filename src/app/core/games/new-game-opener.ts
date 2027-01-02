import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { GAME_IN_PROGRESS_MESSAGE, GameInProgress } from '../game-state/game-in-progress';
import { TOAST_DURATION, ToastService } from '../toast/toast.service';

// « Nouvelle partie » (US-ANG-002 CA-18, CA-19, CA-29 ; US-ANG-006 CA-11, CA-12 ; décision #190 H6) : en « Déconnecté », `isPiloting()` est périmé et ignoré.
// `ToastService.add()` peut refuser le toast (5 déjà affichés) : on ne s'en soucie pas, le clic ne navigue pas pour autant (DEBTS.md).
@Injectable({ providedIn: 'root' })
export class NewGameOpener {
    private readonly gameInProgress = inject(GameInProgress);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);

    open(): void {
        if (this.gameInProgress.isActive()) {
            this.toast.add({ message: GAME_IN_PROGRESS_MESSAGE, type: 'warning', duration: TOAST_DURATION });
            return;
        }
        void this.router.navigate(['/games/new']);
    }
}
