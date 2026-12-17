import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { GameStateService, GameStatus } from '../game-state/game-state.service';
import { ToastService } from '../toast/toast.service';
import { GameService } from './game.service';

// La ligne d'une partie qui offre « Voir », dans la liste et le widget du dashboard : une partie en attente ou ouverte, jamais en question (décision #306).
export function isViewable(status: GameStatus): boolean {
    return status === 'PENDING' || status === 'OPEN';
}

// « Voir » une partie, de la liste (US-ANG-006 CA-5) comme du dashboard (US-ANG-002 CA-16) : une seule règle.
@Injectable({ providedIn: 'root' })
export class GameView {
    private readonly games = inject(GameService);
    private readonly gameState = inject(GameStateService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);

    // Sans état hydraté, `activeGameGuard` renverrait au dashboard.
    async open(id: string, status: GameStatus): Promise<void> {
        if (status === 'OPEN') {
            if (!await this.gameState.resumeOpenGame(id)) {
                this.toast.error('La partie n\'a pas pu être ouverte');
                return;
            }
            await this.router.navigate(['/pilot/play']);
            return;
        }
        // Une lecture en échec, ou une partie qui n'est plus en attente depuis l'affichage : même message, rien n'est hydraté (`initFromGame` fige `PENDING`).
        const game = await this.games.getById(id).catch(() => null);
        if (game?.status !== 'PENDING') {
            this.toast.error('La partie n\'a pas pu être ouverte');
            return;
        }
        this.gameState.initFromGame(game);
        void this.router.navigate(['/pilot/lobby']);
    }
}
