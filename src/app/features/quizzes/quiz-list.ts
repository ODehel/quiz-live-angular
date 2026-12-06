import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PagedResponse, Quiz, QuizService } from './quiz.service';

const PAGE_SIZE = 20;

@Component({
    selector: 'app-quiz-list',
    templateUrl: './quiz-list.html',
    styleUrl: './quiz-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuizList {
    private readonly quizzes = inject(QuizService);
    protected readonly loaded = signal<PagedResponse<Quiz> | null>(null);

    constructor() {
        this.quizzes.getAll({ page: 1, limit: PAGE_SIZE })
            .pipe(takeUntilDestroyed())
            .subscribe(page => this.loaded.set(page));
    }
}
