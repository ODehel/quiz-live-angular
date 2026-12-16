import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { ConfirmOptions } from '../../core/confirmation/confirm-dialog';
import { GameStateService } from '../../core/game-state/game-state.service';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { GameService } from '../../core/games/game.service';

// L'annulation d'une partie, du lobby comme du pilotage : une seule règle (#146, #165).
@Injectable({ providedIn: 'root' })
export class GameCancellation {
    private readonly gameState = inject(GameStateService);
    private readonly games = inject(GameService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly toast = inject(ToastService);
    private readonly router = inject(Router);

    // Vrai quand la partie est supprimée et le maître de jeu renvoyé au dashboard ; faux quand rien n'a changé (refus ou échec du hub, toast d'erreur alors).
    async run(gameId: string, dialog: ConfirmOptions): Promise<boolean> {
        if (!await this.confirmation.ask(dialog)) return false;
        try {
            await this.games.delete(gameId);
        } catch {
            this.toast.add({ message: 'La partie n\'a pas pu être annulée', type: 'error', duration: TOAST_DURATION });
            return false;
        }
        this.gameState.reset();
        this.toast.add({ message: 'Partie annulée', type: 'success', duration: TOAST_DURATION });
        void this.router.navigate(['/dashboard']);
        return true;
    }
}
