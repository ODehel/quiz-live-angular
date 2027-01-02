import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, map, Observable, of, Subject, switchMap, tap, timer } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { hubCodeOf } from '../../core/hub/hub-code';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { dayLabel } from '../../shared/format/day-label';
import { pagedLoading } from '../../shared/paging/paged-loading';
import { Icon } from '../../shared/ui/icon/icon';
import { LoadError } from '../../shared/ui/load-error/load-error';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { LevelCounts, PagedResponse, Quiz, QuizService } from '../../core/quizzes/quiz.service';

const PAGE_SIZE = 20;
// Une recherche part quand la saisie s'arrête, non à chaque lettre (US-ANG-004 CA-5).
const SEARCH_DEBOUNCE_MS = 300;
const DELETE_FAILED = 'Le quiz n\'a pas pu être supprimé';

// Un refus du hub qui dit pourquoi (`error` du corps) ; tout autre échec garde le message générique.
const QUIZ_IN_USE_CODE = 'QUIZ_IN_USE';
const QUIZ_IN_USE_MESSAGE = 'Ce quiz est utilisé par une partie active';

const LEVELS = ['1', '2', '3', '4', '5'] as const;

// « N2 · 3 MCQ · 1 SPEED » : un type absent d'un niveau n'est pas nommé.
function levelLabel(level: string, { MCQ, SPEED }: LevelCounts): string {
    return ['N' + level, MCQ > 0 ? `${MCQ} MCQ` : '', SPEED > 0 ? `${SPEED} SPEED` : ''].filter(part => part !== '').join(' · ');
}

@Component({
    selector: 'app-quiz-list',
    templateUrl: './quiz-list.html',
    styleUrl: './quiz-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Icon, LoadError, Paginator]
})
export class QuizList {
    private readonly quizzes = inject(QuizService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    private readonly confirmation = inject(ConfirmationService);
    protected readonly loaded = signal<PagedResponse<Quiz> | null>(null);
    // Un premier échec laisse la page sans rien à montrer : ni « Chargement... » ni « Aucun quiz », mais un nouvel essai.
    protected readonly failed = signal(false);
    // Le texte demandé au hub ; vide, rien n'est filtré (CA-6).
    private readonly name = signal('');
    // Le texte de la page affichée : le message « aucun résultat » ne parle pas d'une recherche encore en vol.
    private readonly shownName = signal('');
    protected readonly searching = computed(() => this.shownName() !== '');
    private readonly searchRequests = new Subject<{ text: string; immediate: boolean }>();
    protected readonly pages = pagedLoading({
        load: page => this.load(page),
        countOf: page => ({ itemCount: page.data.length, total: page.total, totalPages: page.total_pages }),
        onLoaded: page => this.loaded.set(page)
    });

    protected readonly cards = computed(() => {
        const now = new Date();
        return (this.loaded()?.data ?? []).map(quiz => ({
            ...quiz,
            levels: LEVELS.flatMap(level => {
                const counts = quiz.question_summary.by_level[level];
                return counts.MCQ + counts.SPEED > 0 ? [{ level, label: levelLabel(level, counts) }] : [];
            }),
            created: dayLabel(quiz.created_at, now),
            updated: quiz.last_updated_at === null ? null : dayLabel(quiz.last_updated_at, now)
        }));
    });

    constructor() {
        // Une frappe en attente est abandonnée par la suivante, et par « Réinitialiser ».
        this.searchRequests.pipe(
            switchMap(({ text, immediate }) => immediate ? of({ name: text.trim(), immediate }) : timer(SEARCH_DEBOUNCE_MS).pipe(map(() => ({ name: text.trim(), immediate })))),
            takeUntilDestroyed()
        ).subscribe(({ name, immediate }) => {
            // Une frappe qui ne change pas le texte rogné ne recharge rien ; « Réinitialiser » relance toujours (CA-6).
            if (!immediate && name === this.name()) return;
            this.name.set(name);
            this.pages.goTo(1);
        });
    }

    protected onSearchInput(text: string): void {
        this.searchRequests.next({ text, immediate: false });
    }

    protected onSearchReset(input: HTMLInputElement): void {
        input.value = '';
        this.searchRequests.next({ text: '', immediate: true });
    }

    private load(page: number): Observable<PagedResponse<Quiz>> {
        const name = this.name();
        return this.quizzes.getAll(name !== '' ? { page, limit: PAGE_SIZE, name } : { page, limit: PAGE_SIZE }).pipe(
            tap(() => this.shownName.set(name)),
            catchError(() => {
                this.failed.set(true);
                this.toast.error('Erreur lors du chargement');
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
        const confirmed = await this.confirmation.ask({
            title: 'Supprimer le quiz ?',
            // Le hub garde les résultats d'un quiz joué (US-ANG-004 CA-11, décision #304 du hub).
            message: `Le quiz « ${name} » sera supprimé. Les parties déjà terminées gardent leurs résultats.`,
            confirmLabel: 'Supprimer',
            cancelLabel: 'Annuler',
            variant: 'destructive'
        });
        if (!confirmed) return;
        try {
            await this.quizzes.delete(id);
        } catch (error) {
            const message = hubCodeOf(error) === QUIZ_IN_USE_CODE ? QUIZ_IN_USE_MESSAGE : DELETE_FAILED;
            this.toast.error(message);
            return;
        }
        this.toast.add({ message: 'Quiz supprimé', type: 'success', duration: TOAST_DURATION });
        this.pages.reloadAfterDeletion(this.loaded()?.page ?? 1);
    }
}
