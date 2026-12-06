import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, switchMap } from 'rxjs';
import { ToastService } from '../../core/toast/toast.service';
import { dayLabel } from '../../shared/format/day-label';
import { Icon } from '../../shared/ui/icon/icon';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { PagedResponse, Quiz, QuizService } from './quiz.service';

const PAGE_SIZE = 20;
const TOAST_DURATION = 4000;

@Component({
    selector: 'app-quiz-list',
    templateUrl: './quiz-list.html',
    styleUrl: './quiz-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Icon, Paginator]
})
export class QuizList {
    private readonly quizzes = inject(QuizService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    // Un objet par demande : redemander la même page (après un échec) relance le chargement.
    private readonly pageRequest = signal({ page: 1 });
    protected readonly loaded = signal<PagedResponse<Quiz> | null>(null);
    // Un premier échec laisse la page sans rien à montrer : ni « Chargement... » ni « Aucun quiz ».
    protected readonly failed = signal(false);

    protected readonly cards = computed(() => {
        const now = new Date();
        return (this.loaded()?.data ?? []).map(quiz => ({
            ...quiz,
            created: dayLabel(quiz.created_at, now),
            updated: quiz.last_updated_at === null ? null : dayLabel(quiz.last_updated_at, now)
        }));
    });

    constructor() {
        toObservable(this.pageRequest)
            .pipe(
                switchMap(({ page }) => this.quizzes.getAll({ page, limit: PAGE_SIZE }).pipe(
                    catchError(() => {
                        this.failed.set(true);
                        this.toast.add({ message: 'Erreur lors du chargement', type: 'error', duration: TOAST_DURATION });
                        return EMPTY;
                    })
                )),
                takeUntilDestroyed()
            )
            .subscribe(page => this.loaded.set(page));
    }

    protected onPageChange(page: number): void {
        this.pageRequest.set({ page });
    }

    protected onNewQuizClick(): void {
        void this.router.navigate(['/content/quizzes/new']);
    }

    protected onEditClick(id: string): void {
        void this.router.navigate(['/content/quizzes', id]);
    }
}
