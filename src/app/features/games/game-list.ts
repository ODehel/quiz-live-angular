import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { catchError, Observable, of } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { GameStateService, GameStatus, isInProgressStatus } from '../../core/game-state/game-state.service';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { pagedLoading } from '../../shared/paging/paged-loading';
import { LoadError } from '../../shared/ui/load-error/load-error';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { StatusBadge } from '../../core/game-state/status-badge';
import { GameListPage, GameService } from '../../core/games/game.service';
import { NewGameOpener } from '../../core/games/new-game-opener';
import { GameView, isViewable } from '../../core/games/game-view';

@Component({
    selector: 'app-game-list',
    templateUrl: './game-list.html',
    styleUrl: './game-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, LoadError, Paginator, StatusBadge]
})
export class GameList {
    private readonly newGame = inject(NewGameOpener);
    private readonly games = inject(GameService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly gameState = inject(GameStateService);
    private readonly toast = inject(ToastService);
    private readonly view = inject(GameView);
    protected readonly isViewable = isViewable;
    protected readonly loaded = signal<GameListPage | null>(null);
    // Un échec masque toute la liste (décision #188).
    protected readonly failed = signal(false);
    // Après une suppression, la page courante peut ne plus exister : le hub répond `200` avec `data: []` (#189 H3).
    protected readonly pages = pagedLoading({
        load: page => this.load(page),
        countOf: loaded => loaded && { itemCount: loaded.games.length, total: loaded.total, totalPages: loaded.totalPages },
        onLoaded: loaded => {
            this.failed.set(loaded === null);
            if (loaded !== null) this.loaded.set(loaded);
        }
    });

    protected readonly rows = computed(() => (this.loaded()?.games ?? []).map(game => ({
        ...game,
        // Toute partie en cours se supprime, `PENDING` compris, et une partie en erreur, seule issue (décisions #184 et #330) ; jamais une partie terminée.
        deletable: isInProgressStatus(game.status) || game.status === 'IN_ERROR'
    })));

    // Un échec, de la page demandée comme de la dernière page du repli, est rendu `null`.
    private load(page: number): Observable<GameListPage | null> {
        return this.games.getAll(page).pipe(catchError(() => of(null)));
    }

    protected onNewGameClick(): void {
        this.newGame.open();
    }

    // « Voir » (US-ANG-006 CA-5) : la règle est écrite une fois, pour la liste et le dashboard.
    protected onViewClick(id: string, status: GameStatus): void {
        void this.view.open(id, status);
    }

    // Supprimer une partie active depuis la liste (US-ANG-006 CA-8, décision #184) ; pas `GameCancellation.run` : il vide l'état de pilotage et quitte la liste.
    protected async onDeleteClick(id: string, quizName: string, status: GameStatus): Promise<void> {
        const inError = status === 'IN_ERROR';
        const confirmed = await this.confirmation.ask({
            title: inError ? 'Supprimer la partie en erreur ?' : 'Supprimer la partie en cours ?',
            message: `La partie « ${quizName} » et ses scores seront supprimés.`,
            confirmLabel: 'Supprimer',
            cancelLabel: inError ? 'Conserver la partie' : 'Poursuivre la partie',
            variant: 'destructive'
        });
        if (!confirmed) return;
        try {
            await this.games.delete(id);
        } catch {
            this.toast.error('La partie n\'a pas pu être supprimée');
            return;
        }
        if (this.gameState.state().gameId === id) this.gameState.reset();
        this.pages.reloadAfterDeletion(this.loaded()?.page ?? 1);
        this.toast.add({ message: 'Partie supprimée', type: 'success', duration: TOAST_DURATION });
    }

    protected onPageChange(page: number): void {
        this.pages.goTo(page);
    }
}
