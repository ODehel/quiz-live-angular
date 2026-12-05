import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { GameStatus } from '../../core/game-state/game-state.service';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { GameService } from '../games/game.service';
import { QuizService } from '../quizzes/quiz.service';

const LATEST_GAMES_COUNT = 4;

@Component({
    selector: 'app-latest-games',
    templateUrl: './latest-games.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, StatusBadge]
})
export class LatestGames {
    protected readonly rows = signal<{ id: string; quizName: string; status: GameStatus; createdAt: string }[]>([]);

    protected readonly loading = signal(true);

    constructor() {
        forkJoin({ page: inject(GameService).getAll(1, LATEST_GAMES_COUNT), quizzes: inject(QuizService).list() })
            .pipe(takeUntilDestroyed())
            .subscribe(({ page, quizzes }) => {
                this.rows.set(page.games.map(game => ({
                    ...game,
                    quizName: quizzes.find(quiz => quiz.id === game.quizId)?.name ?? game.quizId
                })));
                this.loading.set(false);
            });
    }
}
