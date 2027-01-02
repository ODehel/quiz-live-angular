import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, shareReplay, tap } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { hubCodeOf } from '../../core/hub/hub-code';
import { ToastService } from '../../core/toast/toast.service';
import { pagedLoading } from '../../shared/paging/paged-loading';
import { Icon } from '../../shared/ui/icon/icon';
import { LoadError } from '../../shared/ui/load-error/load-error';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { ThemeService } from '../../core/themes/theme.service';
import { levelDots } from '../../shared/domain/level-dots/level-dots';
import { Question, QuestionFilters, QuestionList as QuestionListData, QuestionService, QuestionType } from '../../core/questions/question.service';
import { QUESTION_TYPE_ICONS } from '../../core/questions/question-type-icon';
import { QuestionAdvancedFilters } from './question-advanced-filters';
import { invalidBounds } from './question-filter-ranges';

const DELETE_FAILED = 'La question n\'a pas pu être supprimée';
// Les refus du hub qui disent pourquoi (`error` du corps) ; tout autre échec garde le message générique.
const DELETE_REFUSALS = new Map<unknown, string>([
    ['QUESTION_IN_QUIZ', 'Cette question appartient à un ou plusieurs quiz'],
    ['QUESTION_IN_GAME', 'Cette question a été jouée dans une partie']
]);

const TYPE_CHOICES: { value: QuestionType | undefined; label: string }[] = [
    { value: undefined, label: 'Tous' },
    { value: 'MCQ', label: 'MCQ' },
    { value: 'SPEED', label: 'SPEED' }
];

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
    imports: [Icon, LoadError, Paginator, QuestionAdvancedFilters]
})
export class QuestionList {
    private readonly router = inject(Router);
    private readonly questions = inject(QuestionService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly toast = inject(ToastService);
    protected readonly pages: ReturnType<typeof pagedLoading>;
    private readonly list = signal<LoadedQuestions | null>(null);
    // Un échec de l'un des deux appels masque toute la liste, y compris celle d'une page déjà lue ; le paginateur reste.
    protected readonly failed = signal(false);

    protected readonly typeChoices = TYPE_CHOICES;
    protected readonly themes = signal<{ id: string; name: string }[]>([]);
    // Ce que les contrôles montrent ; `applied` en est la dernière valeur envoyable (CA-5 : une plage inversée n'est jamais envoyée).
    protected readonly filters = signal<QuestionFilters>({});
    protected readonly applied = signal<QuestionFilters>({});
    protected readonly filtering = computed(() => Object.keys(this.applied()).length > 0);

    // Le total est celui du hub, pas le nombre de cartes de la page affichée ; inconnu tant que la liste est en échec.
    protected readonly total = computed(() => (this.failed() ? undefined : this.list()?.page.total));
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
            tap(names => this.themes.set(Array.from(names, ([id, name]) => ({ id, name })))),
            shareReplay(1)
        );
        this.pages = pagedLoading({
            load: page => this.load(page, themeNames),
            countOf: loaded => loaded && { itemCount: loaded.page.questions.length, total: loaded.page.total, totalPages: loaded.page.totalPages },
            onLoaded: loaded => {
                this.failed.set(loaded === null);
                if (loaded !== null) this.list.set(loaded);
            }
        });
    }

    // Un échec est rendu `null` plutôt que propagé : l'abonnement de `pagedLoading` reste vivant pour la page suivante.
    private load(page: number, themeNames: Observable<Map<string, string>>): Observable<LoadedQuestions | null> {
        return forkJoin({ page: this.questions.list(page, this.applied()), themeNames }).pipe(catchError(() => of(null)));
    }

    protected onPageChange(page: number): void {
        this.pages.goTo(page);
    }

    // Le thème et le type partent de ce qui filtre déjà : une plage jamais envoyée ne les bloque pas.
    protected onThemeChange(value: string): void {
        this.filter({ ...this.applied(), themeId: value === '' ? undefined : value });
    }

    protected onTypeChange(type: QuestionType | undefined): void {
        this.filter({ ...this.applied(), type });
    }

    protected onRangesChange(ranges: Partial<QuestionFilters>): void {
        this.filter({ ...this.filters(), ...ranges });
    }

    // Le popover fermé, une plage jamais envoyée ne se verrait plus : elle est oubliée.
    protected onAdvancedFiltersClosed(): void {
        this.filters.set(this.applied());
    }

    protected onResetClick(): void {
        this.filter({});
    }

    // Un filtre qui change ramène à la première page ; une plage invalide est montrée mais pas envoyée.
    private filter(next: QuestionFilters): void {
        const filters = Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined)) as QuestionFilters;
        this.filters.set(filters);
        if (invalidBounds(filters).size > 0) return;
        this.applied.set(filters);
        this.pages.goTo(1);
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
            this.toast.error(DELETE_REFUSALS.get(hubCodeOf(error)) ?? DELETE_FAILED);
            return;
        }
        this.pages.reloadAfterDeletion(this.list()?.page.page ?? 1);
    }

    protected onNewQuestionClick(): void {
        void this.router.navigate(['/content/questions/new']);
    }
}
