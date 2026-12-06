import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { dayLabel } from '../../shared/format/day-label';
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

    protected readonly cards = computed(() => {
        const now = new Date();
        return (this.loaded()?.data ?? []).map(quiz => ({
            ...quiz,
            created: dayLabel(quiz.created_at, now),
            updated: quiz.last_updated_at === null ? null : dayLabel(quiz.last_updated_at, now)
        }));
    });

    constructor() {
        this.quizzes.getAll({ page: 1, limit: PAGE_SIZE })
            .pipe(takeUntilDestroyed())
            .subscribe(page => this.loaded.set(page));
    }
}
