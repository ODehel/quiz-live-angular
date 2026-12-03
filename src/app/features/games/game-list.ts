import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { QuizService } from '../quizzes/quiz.service';
import { GameService } from './game.service';

@Component({
    selector: 'app-game-list',
    templateUrl: './game-list.html',
    styleUrl: './game-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameList {
    constructor() {
        forkJoin({ games: inject(GameService).getAll(1), quizzes: inject(QuizService).list() })
            .pipe(takeUntilDestroyed())
            .subscribe();
    }
}
