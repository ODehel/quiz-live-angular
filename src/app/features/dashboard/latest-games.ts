import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, of } from 'rxjs';
import { GameStatus } from '../../core/game-state/game-state.service';
import { StatusBadge } from '../../core/game-state/status-badge';
import { GameService } from '../../core/games/game.service';
import { GameView, isViewable } from '../../core/games/game-view';
import { QuizService } from '../../core/quizzes/quiz.service';

const LATEST_GAMES_COUNT = 4;

export interface LatestGame {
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
    private readonly view = inject(GameView);
    protected readonly isViewable = isViewable;
    protected readonly loading = signal(true);
    // `null` = les parties n'ont pas pu être lues : le gabarit affiche `—`.
    protected readonly rows = signal<LatestGame[] | null>([]);
    // La partie la plus récente, ou `null` tant que les parties ne sont pas lues, en échec ou sans partie : le dashboard en tire sa bannière d'erreur (CA-41).
    readonly latest = output<LatestGame | null>();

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
                this.latest.emit(rows?.[0] ?? null);
            });
    }

    // « Voir » (CA-16) : même règle que la liste des parties (US-ANG-006 CA-5), écrite une fois.
    protected onViewClick(id: string, status: GameStatus): void {
        void this.view.open(id, status);
    }
}
