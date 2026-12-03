import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { ToastService } from '../../core/toast/toast.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { QuizService } from '../quizzes/quiz.service';
import { GameListPage, GameService } from './game.service';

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
    private readonly gameState = inject(GameStateService);
    private readonly webSocket = inject(WebSocketService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    private readonly requestedPage = signal(1);
    protected readonly loaded = signal<LoadedGames | null>(null);
    // Un échec de l'un des deux appels masque toute la liste (décision #188).
    protected readonly failed = signal(false);

    protected readonly rows = computed(() => {
        const loaded = this.loaded();
        return (loaded?.page.games ?? []).map(game => ({
            ...game,
            quizName: loaded?.quizNames.get(game.quizId) ?? game.quizId
        }));
    });

    constructor() {
        const games = inject(GameService);
        const quizzes = inject(QuizService);
        toObservable(this.requestedPage)
            .pipe(
                switchMap(page => forkJoin({ page: games.getAll(page), quizzes: quizzes.list() }).pipe(
                    map(({ page, quizzes }): LoadedGames => ({
                        page,
                        quizNames: new Map(quizzes.map(quiz => [quiz.id, quiz.name]))
                    })),
                    catchError(() => of(null))
                )),
                takeUntilDestroyed()
            )
            .subscribe(loaded => {
                this.failed.set(loaded === null);
                if (loaded !== null) this.loaded.set(loaded);
            });
    }

    protected onNewGameClick(): void {
        if (this.gameState.isPiloting() && !this.webSocket.isDisconnected()) {
            this.toast.add({ message: 'Une partie est déjà en cours', type: 'warning', duration: 4000 });
            return;
        }
        void this.router.navigate(['/games/new']);
    }

    protected onPageChange(page: number): void {
        this.requestedPage.set(page);
    }
}
