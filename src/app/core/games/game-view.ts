import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { GameStateService, GameStatus } from '../game-state/game-state.service';
import { ToastService } from '../toast/toast.service';
import { GameService } from './game.service';

// La ligne d'une partie qui offre « Voir », dans la liste et le widget du dashboard : une partie en attente, ouverte ou terminée, jamais en question (décision #306).
// Une partie en erreur aussi : le hub en sert les résultats partiels (US-013 CA-17, décision #297).
export function isViewable(status: GameStatus): boolean {
    return status === 'PENDING' || status === 'OPEN' || status === 'COMPLETED' || status === 'IN_ERROR';
}

// « Voir » une partie, de la liste (US-ANG-006 CA-5, CA-6) comme du dashboard (US-ANG-002 CA-15, CA-16) : une seule règle, un seul message d'échec.
@Injectable({ providedIn: 'root' })
export class GameView {
    private readonly games = inject(GameService);
    private readonly gameState = inject(GameStateService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);

    // Sans état hydraté, `activeGameGuard` renverrait au dashboard.
    async open(id: string, status: GameStatus): Promise<void> {
        // Une partie terminée ou en erreur (US-ANG-006 CA-4) : les résultats, partiels pour la seconde, se relisent du hub sur leur écran, rien n'est hydraté.
        if (status === 'COMPLETED' || status === 'IN_ERROR') {
            await this.router.navigate(['/games', id, 'results']);
            return;
        }
        const opened = status === 'OPEN' ? await this.openPlay(id) : await this.openLobby(id);
        if (!opened) this.toast.error('La partie n\'a pas pu être ouverte');
    }

    // Une partie en attente (US-ANG-006 CA-5) : relue par REST. Une lecture en échec, ou une partie qui n'est plus en attente depuis l'affichage :
    // rien n'est hydraté (`initFromGame` fige `PENDING`).
    private async openLobby(id: string): Promise<boolean> {
        const game = await this.games.getById(id).catch(() => null);
        if (game?.status !== 'PENDING') return false;
        this.gameState.initFromGame(game);
        void this.router.navigate(['/pilot/lobby']);
        return true;
    }

    // Une partie ouverte (US-ANG-006 CA-6, décision #306) : reprise par le sync du hub, sauf si elle est déjà démarrée en mémoire,
    // dont l'état local plus riche n'est jamais écrasé ; une partie `PENDING` de même id (réponse de `/start` perdue) passe par le sync (#306 (c)).
    private async openPlay(id: string): Promise<boolean> {
        const started = this.gameState.isActive() && this.gameState.state().gameId === id;
        if (!started && !await this.gameState.resumeOpenGame(id)) return false;
        await this.router.navigate(['/pilot/play']);
        return true;
    }
}
