import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { forkJoin, map, shareReplay, switchMap } from 'rxjs';
import { Icon } from '../../shared/ui/icon/icon';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { ThemeService } from '../themes/theme.service';
import { Question, QuestionList as QuestionListData, QuestionService } from './question.service';

const LEVEL_RANKS = [1, 2, 3, 4, 5];

interface QuestionCard extends Question {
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
    private readonly pageRequest = signal(1);
    private readonly list = signal<{ page: QuestionListData; themeNames: Map<string, string> } | null>(null);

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
            levelDots: LEVEL_RANKS.map(rank => rank <= question.level)
        }));
    });

    constructor() {
        const questions = inject(QuestionService);
        // Les thèmes ne dépendent pas de la page : lus une fois, rejoués aux pages suivantes.
        const themeNames = inject(ThemeService).list().pipe(
            map(({ themes }) => new Map(themes.map(theme => [theme.id, theme.name]))),
            shareReplay(1)
        );
        toObservable(this.pageRequest)
            .pipe(
                switchMap(page => forkJoin({ page: questions.list(page), themeNames })),
                takeUntilDestroyed()
            )
            .subscribe(list => this.list.set(list));
    }

    protected onPageChange(page: number): void {
        this.pageRequest.set(page);
    }
}
