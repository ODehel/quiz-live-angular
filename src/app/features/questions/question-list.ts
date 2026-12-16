import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin, map, Observable, shareReplay } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { hubCodeOf } from '../../core/hub/hub-code';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { pagedLoading } from '../../shared/paging/paged-loading';
import { Icon } from '../../shared/ui/icon/icon';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { ThemeService } from '../../core/themes/theme.service';
import { levelDots } from '../../shared/domain/level-dots/level-dots';
import { Question, QuestionList as QuestionListData, QuestionService } from '../../core/questions/question.service';
import { QUESTION_TYPE_ICONS } from '../../core/questions/question-type-icon';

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
    typeIcon: string;
    themeName: string | undefined;
    levelDots: boolean[];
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
    private readonly pages: ReturnType<typeof pagedLoading>;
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
            typeIcon: QUESTION_TYPE_ICONS[question.type],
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
        this.pages = pagedLoading({
            load: page => this.load(page, themeNames),
            countOf: ({ page }) => ({ itemCount: page.questions.length, total: page.total, totalPages: page.totalPages }),
            onLoaded: list => this.list.set(list)
        });
    }

    private load(page: number, themeNames: Observable<Map<string, string>>): Observable<LoadedQuestions> {
        return forkJoin({ page: this.questions.list(page), themeNames });
    }

    protected onPageChange(page: number): void {
        this.pages.goTo(page);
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
        this.pages.reloadAfterDeletion(this.list()?.page.page ?? 1);
    }

    protected onNewQuestionClick(): void {
        void this.router.navigate(['/content/questions/new']);
    }
}
