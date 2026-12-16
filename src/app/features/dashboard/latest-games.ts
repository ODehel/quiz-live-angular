import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { GameStateService, GameStatus } from '../../core/game-state/game-state.service';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { GameService } from '../../core/games/game.service';
import { QuizService } from '../../core/quizzes/quiz.service';

const LATEST_GAMES_COUNT = 4;

interface LatestGame {
    id: string;
    quizName: string;
    status: GameStatus;
    createdAt: string;
}

@Component({
    selector: 'app-latest-games',
    templateUrl: './latest-games.html',
    styleUrl: './latest-games.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, StatusBadge]
})
export class LatestGames {
    private readonly games = inject(GameService);
    private readonly gameState = inject(GameStateService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    protected readonly loading = signal(true);
    // `null` = les parties n'ont pas pu être lues : le gabarit affiche `—`.
    protected readonly rows = signal<LatestGame[] | null>([]);

    constructor() {
        // Chaque appel gère son erreur seul (CA-5) : sans les quiz on affiche l'identifiant, sans les parties un `—`.
        forkJoin({
            page: this.games.getAll(1, LATEST_GAMES_COUNT).pipe(catchError(() => of(null))),
            quizzes: inject(QuizService).list().pipe(catchError(() => of([])))
        })
            .pipe(map(({ page, quizzes }) => page && page.games.map(game => ({
                ...game,
                quizName: quizzes.find(quiz => quiz.id === game.quizId)?.name ?? game.quizId
            }))), takeUntilDestroyed())
            .subscribe(rows => {
                this.rows.set(rows);
                this.loading.set(false);
            });
    }

    // « Voir » une partie en attente (CA-16) : même règle que `GameList.onViewClick` (US-ANG-006 CA-5).
    protected async onViewClick(id: string): Promise<void> {
        // Une lecture en échec, ou une partie qui n'est plus en attente depuis l'affichage : même message, rien n'est hydraté (`initFromGame` fige `PENDING`).
        const game = await this.games.getById(id).catch(() => null);
        if (game?.status !== 'PENDING') {
            this.toast.add({ message: 'La partie n\'a pas pu être ouverte', type: 'error', duration: TOAST_DURATION });
            return;
        }
        this.gameState.initFromGame(game);
        void this.router.navigate(['/pilot/lobby']);
    }
}
