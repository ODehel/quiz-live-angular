import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { dayLabel } from '../../shared/format/day-label';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { PagedResponse, Quiz, QuizService } from './quiz.service';

const PAGE_SIZE = 20;

@Component({
    selector: 'app-quiz-list',
    templateUrl: './quiz-list.html',
    styleUrl: './quiz-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Paginator]
})
export class QuizList {
    private readonly quizzes = inject(QuizService);
    private readonly requestedPage = signal(1);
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
        toObservable(this.requestedPage)
            .pipe(
                switchMap(page => this.quizzes.getAll({ page, limit: PAGE_SIZE })),
                takeUntilDestroyed()
            )
            .subscribe(page => this.loaded.set(page));
    }

    protected onPageChange(page: number): void {
        this.requestedPage.set(page);
    }
}
