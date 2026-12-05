import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { forkJoin, map, Observable, of, shareReplay, switchMap } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { hubCodeOf } from '../../core/hub/hub-code';
import { ToastService } from '../../core/toast/toast.service';
import { Icon } from '../../shared/ui/icon/icon';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { ThemeService } from '../themes/theme.service';
import { levelDots } from './level-dots';
import { Question, QuestionList as QuestionListData, QuestionService } from './question.service';

const TOAST_DURATION = 4000;
const DELETE_FAILED = 'La question n\'a pas pu être supprimée';
// Les refus du hub qui disent pourquoi (`error` du corps) ; tout autre échec garde le message générique.
const DELETE_REFUSALS = new Map<unknown, string>([
    ['QUESTION_IN_QUIZ', 'Cette question appartient à un ou plusieurs quiz'],
    ['QUESTION_IN_GAME', 'Cette question a été jouée dans une partie']
]);

interface LoadedQuestions {
    page: QuestionListData;
    themeNames: Map<string, string>;
}

interface QuestionCard extends Question {
    themeName: string | undefined;
    levelDots: boolean[];
}

// Une page vide alors que des questions existent : la page demandée est au-delà de la dernière.
function isPastTheEnd(page: QuestionListData): boolean {
    return page.questions.length === 0 && page.total > 0;
}

@Component({
    selector: 'app-question-list',
    templateUrl: './question-list.html',
    styleUrl: './question-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Icon, Paginator]
})
export class QuestionList {
    private readonly router = inject(Router);
    private readonly questions = inject(QuestionService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly toast = inject(ToastService);
    // Un objet par demande : redemander la même page (après une suppression) relance le chargement.
    private readonly pageRequest = signal({ page: 1, fallBackOnLastPage: false });
    private readonly list = signal<LoadedQuestions | null>(null);

    // Le total est celui du hub, pas le nombre de cartes de la page affichée.
    protected readonly total = computed(() => this.list()?.page.total);
    // Le paginateur n'existe que s'il y a plusieurs pages (comme la liste des parties).
    protected readonly paging = computed(() => {
        const page = this.list()?.page;
        return page !== undefined && page.totalPages > 1 ? { page: page.page, totalPages: page.totalPages } : null;
    });
    protected readonly cards = computed<QuestionCard[]>(() => {
        const list = this.list();
        return (list?.page.questions ?? []).map(question => ({
            ...question,
            themeName: list?.themeNames.get(question.themeId),
            levelDots: levelDots(question.level)
        }));
    });

    constructor() {
        // Les thèmes ne dépendent pas de la page : lus une fois, rejoués aux pages suivantes.
        const themeNames = inject(ThemeService).list().pipe(
            map(({ themes }) => new Map(themes.map(theme => [theme.id, theme.name]))),
            shareReplay(1)
        );
        toObservable(this.pageRequest)
            .pipe(
                switchMap(({ page, fallBackOnLastPage }) => this.load(page, themeNames).pipe(
                    // Après une suppression, la page courante peut ne plus exister : le hub répond `200` avec `data: []`.
                    switchMap(loaded => fallBackOnLastPage && isPastTheEnd(loaded.page) ? this.load(loaded.page.totalPages, themeNames) : of(loaded))
                )),
                takeUntilDestroyed()
            )
            .subscribe(list => this.list.set(list));
    }

    private load(page: number, themeNames: Observable<Map<string, string>>): Observable<LoadedQuestions> {
        return forkJoin({ page: this.questions.list(page), themeNames });
    }

    protected onPageChange(page: number): void {
        this.pageRequest.set({ page, fallBackOnLastPage: false });
    }

    protected onEditClick(id: string): void {
        void this.router.navigate(['/content/questions', id]);
    }

    protected async onDeleteClick({ id, title }: Question): Promise<void> {
        const confirmed = await this.confirmation.ask({
            title: 'Supprimer la question ?',
            message: `La question « ${title} » sera supprimée.`,
            confirmLabel: 'Supprimer',
            cancelLabel: 'Annuler',
            variant: 'destructive'
        });
        if (!confirmed) return;
        try {
            await this.questions.delete(id);
        } catch (error) {
            this.toast.add({ message: DELETE_REFUSALS.get(hubCodeOf(error)) ?? DELETE_FAILED, type: 'error', duration: TOAST_DURATION });
            return;
        }
        this.pageRequest.set({ page: this.list()?.page.page ?? 1, fallBackOnLastPage: true });
    }

    protected onNewQuestionClick(): void {
        void this.router.navigate(['/content/questions/new']);
    }
}
