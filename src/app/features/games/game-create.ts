import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { QuizService, QuizSummary } from '../quizzes/quiz.service';

@Component({
    selector: 'app-game-create',
    templateUrl: './game-create.html',
    styleUrl: './game-create.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameCreate {
    protected readonly quizzes = signal<QuizSummary[] | null>(null);

    constructor() {
        inject(QuizService).list()
            .pipe(takeUntilDestroyed())
            .subscribe(quizzes => this.quizzes.set(quizzes));
    }
}
