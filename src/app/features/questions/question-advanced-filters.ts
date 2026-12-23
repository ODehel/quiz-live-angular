import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { QuestionFilters } from '../../core/questions/question.service';
import { Icon } from '../../shared/ui/icon/icon';
import { activeRangeCount, invalidBounds, LEVEL_RANGE, NUMBER_RANGES, RangeKey, RANGES, rangeSummary } from './question-filter-ranges';

const LEVELS = [1, 2, 3, 4, 5];

// Le bouton « Filtres avancés » et son popover : les trois plages. L'écran garde les filtres, ce composant ne garde que son ouverture.
@Component({
    selector: 'app-question-advanced-filters',
    templateUrl: './question-advanced-filters.html',
    styleUrl: './question-advanced-filters.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Icon],
    host: {
        '(document:click)': 'onDocumentClick($event.target)',
        '(document:keydown.escape)': 'onLeave()'
    }
})
export class QuestionAdvancedFilters {
    // Ce que les champs montrent, et ce qui filtre réellement la liste.
    readonly filters = input.required<QuestionFilters>();
    readonly applied = input.required<QuestionFilters>();
    readonly rangesChange = output<Partial<QuestionFilters>>();
    readonly closed = output<void>();

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly toggle = viewChild.required<ElementRef<HTMLButtonElement>>('toggle');

    protected readonly open = signal(false);
    protected readonly levels = LEVELS;
    protected readonly levelRange = LEVEL_RANGE;
    protected readonly numberRanges = NUMBER_RANGES;
    protected readonly invalid = computed(() => invalidBounds(this.filters()));
    protected readonly count = computed(() => activeRangeCount(this.applied()));
    protected readonly summary = rangeSummary;

    protected onToggleClick(): void {
        if (this.open()) this.close();
        else this.open.set(true);
    }

    // Échap ou la croix : le focus revient au bouton, le champ qui l'avait n'existe plus.
    protected onLeave(): void {
        if (!this.open()) return;
        this.close();
        this.toggle().nativeElement.focus();
    }

    protected onDocumentClick(target: EventTarget | null): void {
        if (this.open() && !this.host.nativeElement.contains(target as Node)) this.close();
    }

    // `''` : une borne laissée vide.
    protected onBoundChange(key: RangeKey, value: string): void {
        this.rangesChange.emit({ [key]: value === '' ? undefined : Number(value) });
    }

    protected onResetClick(): void {
        this.rangesChange.emit(Object.fromEntries(RANGES.flatMap(({ minKey, maxKey }) => [[minKey, undefined], [maxKey, undefined]])));
    }

    private close(): void {
        this.open.set(false);
        this.closed.emit();
    }
}
