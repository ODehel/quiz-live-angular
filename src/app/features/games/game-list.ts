import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { GameStateService, isInProgressStatus } from '../../core/game-state/game-state.service';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { pagedLoading } from '../../shared/paging/paged-loading';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { QuizService } from '../../core/quizzes/quiz.service';
import { GameListPage, GameService } from '../../core/games/game.service';
import { NewGameOpener } from '../../core/games/new-game-opener';

interface LoadedGames {
    page: GameListPage;
    quizNames: Map<string, string>;
}

@Component({
    selector: 'app-game-list',
    templateUrl: './game-list.html',
    styleUrl: './game-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Paginator, StatusBadge]
})
export class GameList {
    private readonly newGame = inject(NewGameOpener);
    private readonly games = inject(GameService);
    private readonly quizzes = inject(QuizService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly gameState = inject(GameStateService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    protected readonly loaded = signal<LoadedGames | null>(null);
    // Un échec de l'un des deux appels masque toute la liste (décision #188).
    protected readonly failed = signal(false);
    // Après une suppression, la page courante peut ne plus exister : le hub répond `200` avec `data: []` (#189 H3).
    private readonly pages = pagedLoading({
        load: page => this.load(page),
        countOf: loaded => loaded && { itemCount: loaded.page.games.length, total: loaded.page.total, totalPages: loaded.page.totalPages },
        onLoaded: loaded => {
            this.failed.set(loaded === null);
            if (loaded !== null) this.loaded.set(loaded);
        }
    });

    protected readonly rows = computed(() => {
        const loaded = this.loaded();
        return (loaded?.page.games ?? []).map(game => ({
            ...game,
            quizName: loaded?.quizNames.get(game.quizId) ?? game.quizId,
            // Toute partie en cours se supprime, `PENDING` compris ; jamais une partie terminée ni en erreur (décision #184).
            deletable: isInProgressStatus(game.status)
        }));
    });

    // Un échec, de la page demandée comme de la dernière page du repli, est rendu `null`.
    private load(page: number): Observable<LoadedGames | null> {
        return forkJoin({ page: this.games.getAll(page), quizzes: this.quizzes.list() }).pipe(
            map(({ page, quizzes }) => ({
                page,
                quizNames: new Map(quizzes.map(quiz => [quiz.id, quiz.name]))
            })),
            catchError(() => of(null))
        );
    }

    protected onNewGameClick(): void {
        this.newGame.open();
    }

    // « Voir » une partie en attente (US-ANG-006 CA-5) : sans état hydraté, `activeGameGuard` renverrait au dashboard.
    protected async onViewClick(id: string): Promise<void> {
        // Une lecture en échec, ou une partie qui n'est plus en attente depuis la liste : même message, rien n'est hydraté (`initFromGame` fige `PENDING`).
        const game = await this.games.getById(id).catch(() => null);
        if (game?.status !== 'PENDING') {
            this.toast.add({ message: 'La partie n\'a pas pu être ouverte', type: 'error', duration: TOAST_DURATION });
            return;
        }
        this.gameState.initFromGame(game);
        void this.router.navigate(['/pilot/lobby']);
    }

    // Supprimer une partie active depuis la liste (US-ANG-006 CA-8, décision #184) ; pas `GameCancellation.run` : il vide l'état de pilotage et quitte la liste.
    protected async onDeleteClick(id: string, quizName: string): Promise<void> {
        const confirmed = await this.confirmation.ask({
            title: 'Supprimer la partie en cours ?',
            message: `La partie « ${quizName} » et ses scores seront supprimés.`,
            confirmLabel: 'Supprimer',
            cancelLabel: 'Poursuivre la partie',
            variant: 'destructive'
        });
        if (!confirmed) return;
        try {
            await this.games.delete(id);
        } catch {
            this.toast.add({ message: 'La partie n\'a pas pu être supprimée', type: 'error', duration: TOAST_DURATION });
            return;
        }
        if (this.gameState.state().gameId === id) this.gameState.reset();
        this.pages.reloadAfterDeletion(this.loaded()?.page.page ?? 1);
        this.toast.add({ message: 'Partie supprimée', type: 'success', duration: TOAST_DURATION });
    }

    protected onPageChange(page: number): void {
        this.pages.goTo(page);
    }
}
