import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { GameStateService, isActiveStatus } from '../../core/game-state/game-state.service';
import { ToastService } from '../../core/toast/toast.service';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { QuizService } from '../quizzes/quiz.service';
import { GameListPage, GameService } from './game.service';
import { NewGameOpener } from './new-game-opener';

const TOAST_DURATION = 4000;

interface LoadedGames {
    page: GameListPage;
    quizNames: Map<string, string>;
}

// Une page vide alors que des parties existent : la page demandée est au-delà de la dernière.
function isPastTheEnd(page: GameListPage): boolean {
    return page.games.length === 0 && page.total > 0;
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
    // Un objet par demande : redemander la même page (après une suppression) relance le chargement.
    private readonly pageRequest = signal({ page: 1, fallBackOnLastPage: false });
    protected readonly loaded = signal<LoadedGames | null>(null);
    // Un échec de l'un des deux appels masque toute la liste (décision #188).
    protected readonly failed = signal(false);

    protected readonly rows = computed(() => {
        const loaded = this.loaded();
        return (loaded?.page.games ?? []).map(game => ({
            ...game,
            quizName: loaded?.quizNames.get(game.quizId) ?? game.quizId,
            // Toute partie en cours se supprime, `PENDING` compris ; jamais une partie terminée ni en erreur (décision #184).
            deletable: game.status === 'PENDING' || isActiveStatus(game.status)
        }));
    });

    constructor() {
        toObservable(this.pageRequest)
            .pipe(
                switchMap(({ page, fallBackOnLastPage }) => this.load(page).pipe(
                    // Après une suppression, la page courante peut ne plus exister : le hub répond `200` avec `data: []` (#189 H3).
                    switchMap(loaded => fallBackOnLastPage && isPastTheEnd(loaded.page) ? this.load(loaded.page.totalPages) : of(loaded)),
                    catchError(() => of(null))
                )),
                takeUntilDestroyed()
            )
            .subscribe(loaded => {
                this.failed.set(loaded === null);
                if (loaded !== null) this.loaded.set(loaded);
            });
    }

    private load(page: number): Observable<LoadedGames> {
        return forkJoin({ page: this.games.getAll(page), quizzes: this.quizzes.list() }).pipe(
            map(({ page, quizzes }) => ({
                page,
                quizNames: new Map(quizzes.map(quiz => [quiz.id, quiz.name]))
            }))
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
        this.pageRequest.set({ page: this.loaded()?.page.page ?? 1, fallBackOnLastPage: true });
        this.toast.add({ message: 'Partie supprimée', type: 'success', duration: TOAST_DURATION });
    }

    protected onPageChange(page: number): void {
        this.pageRequest.set({ page, fallBackOnLastPage: false });
    }
}
