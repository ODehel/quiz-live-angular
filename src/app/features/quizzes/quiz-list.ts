import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, EMPTY, firstValueFrom, Observable } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { hubCodeOf } from '../../core/hub/hub-code';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { dayLabel } from '../../shared/format/day-label';
import { pagedLoading } from '../../shared/paging/paged-loading';
import { Icon } from '../../shared/ui/icon/icon';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { GameService } from '../../core/games/game.service';
import { PagedResponse, Quiz, QuizService } from '../../core/quizzes/quiz.service';

const PAGE_SIZE = 20;
// Une seule page de parties est lue pour compter celles du quiz (US-ANG-004 CA-11) : au-delà, N est sous-estimé.
const GAMES_PAGE_LIMIT = 100;
const DELETE_FAILED = 'Le quiz n\'a pas pu être supprimé';

// Un refus du hub qui dit pourquoi (`error` du corps) ; tout autre échec garde le message générique.
const QUIZ_IN_USE_CODE = 'QUIZ_IN_USE';
const QUIZ_IN_USE_MESSAGE = 'Ce quiz est utilisé par une partie active';

function confirmationTitle(gameCount: number): string {
    if (gameCount === 0) return 'Supprimer le quiz ?';
    return gameCount === 1 ? 'Supprimer le quiz et sa partie terminée ?' : `Supprimer le quiz et ses ${gameCount} parties terminées ?`;
}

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
    private readonly games = inject(GameService);
    private readonly confirmation = inject(ConfirmationService);
    protected readonly loaded = signal<PagedResponse<Quiz> | null>(null);
    // Un premier échec laisse la page sans rien à montrer : ni « Chargement... » ni « Aucun quiz ».
    protected readonly failed = signal(false);
    private readonly pages = pagedLoading({
        load: page => this.load(page),
        countOf: page => ({ itemCount: page.data.length, total: page.total, totalPages: page.total_pages }),
        onLoaded: page => this.loaded.set(page)
    });

    protected readonly cards = computed(() => {
        const now = new Date();
        return (this.loaded()?.data ?? []).map(quiz => ({
            ...quiz,
            created: dayLabel(quiz.created_at, now),
            updated: quiz.last_updated_at === null ? null : dayLabel(quiz.last_updated_at, now)
        }));
    });

    private load(page: number): Observable<PagedResponse<Quiz>> {
        return this.quizzes.getAll({ page, limit: PAGE_SIZE }).pipe(
            catchError(() => {
                this.failed.set(true);
                this.toast.add({ message: 'Erreur lors du chargement', type: 'error', duration: TOAST_DURATION });
                return EMPTY;
            })
        );
    }

    protected onPageChange(page: number): void {
        this.pages.goTo(page);
    }

    protected onNewQuizClick(): void {
        void this.router.navigate(['/content/quizzes/new']);
    }

    protected onEditClick(id: string): void {
        void this.router.navigate(['/content/quizzes', id]);
    }

    protected async onDeleteClick({ id, name }: Quiz): Promise<void> {
        let gameCount: number;
        try {
            const { games } = await firstValueFrom(this.games.getAll(1, GAMES_PAGE_LIMIT));
            gameCount = games.filter(game => game.quizId === id).length;
        } catch {
            this.toast.add({ message: DELETE_FAILED, type: 'error', duration: TOAST_DURATION });
            return;
        }
        const confirmed = await this.confirmation.ask({
            title: confirmationTitle(gameCount),
            message: `Le quiz « ${name} » sera supprimé.`,
            confirmLabel: 'Supprimer',
            cancelLabel: 'Annuler',
            variant: 'destructive'
        });
        if (!confirmed) return;
        try {
            await this.quizzes.delete(id);
        } catch (error) {
            const message = hubCodeOf(error) === QUIZ_IN_USE_CODE ? QUIZ_IN_USE_MESSAGE : DELETE_FAILED;
            this.toast.add({ message, type: 'error', duration: TOAST_DURATION });
            return;
        }
        this.toast.add({ message: 'Quiz supprimé', type: 'success', duration: TOAST_DURATION });
        this.pages.reloadAfterDeletion(this.loaded()?.page ?? 1);
    }
}
