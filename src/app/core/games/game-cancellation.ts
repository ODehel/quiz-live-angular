import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService } from '../confirmation/confirmation.service';
import { ConfirmOptions } from '../confirmation/confirm-dialog';
import { GameStateService } from '../game-state/game-state.service';
import { TOAST_DURATION, ToastService } from '../toast/toast.service';
import { GameService } from './game.service';

// L'annulation d'une partie, du lobby comme du pilotage : une seule règle (#146, #165).
@Injectable({ providedIn: 'root' })
export class GameCancellation {
    private readonly gameState = inject(GameStateService);
    private readonly games = inject(GameService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly toast = inject(ToastService);
    private readonly router = inject(Router);

    private readonly pending = signal(false);
    // Vrai tant que le `DELETE` de cette annulation est en cours : le `game_abandoned` que le hub envoie alors est la réponse à cet appel, pas une nouvelle (CA-91).
    readonly deleting = this.pending.asReadonly();

    // Vrai quand la partie est supprimée et le maître de jeu renvoyé au dashboard ; faux quand rien n'a changé (refus ou échec du hub, toast d'erreur alors).
    async run(gameId: string, dialog: ConfirmOptions): Promise<boolean> {
        // Le hub annonce l'abandon pendant que la question est posée : la partie n'existe plus, la confirmation n'a plus d'objet.
        const announced = this.gameState.abandoned$.subscribe(() => this.confirmation.dismiss());
        try {
            if (!await this.confirmation.ask(dialog)) return false;
        } finally {
            announced.unsubscribe();
        }
        this.pending.set(true);
        try {
            await this.games.delete(gameId);
        } catch {
            this.toast.error('La partie n\'a pas pu être annulée');
            return false;
        } finally {
            this.pending.set(false);
        }
        this.gameState.reset();
        this.toast.add({ message: 'Partie annulée', type: 'success', duration: TOAST_DURATION });
        void this.router.navigate(['/dashboard']);
        return true;
    }
}
