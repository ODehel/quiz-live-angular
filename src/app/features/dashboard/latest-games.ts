import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { GameService } from '../games/game.service';
import { QuizService } from '../quizzes/quiz.service';

const LATEST_GAMES_COUNT = 4;

@Component({
    selector: 'app-latest-games',
    templateUrl: './latest-games.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class LatestGames {
    constructor() {
        forkJoin({ page: inject(GameService).getAll(1, LATEST_GAMES_COUNT), quizzes: inject(QuizService).list() })
            .pipe(takeUntilDestroyed())
            .subscribe();
    }
}
