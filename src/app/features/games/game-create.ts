import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { QuizService, QuizSummary } from '../quizzes/quiz.service';
import { MAX_PARTICIPANTS, MIN_PARTICIPANTS, participantNameProblems } from './participant-names';

interface ParticipantRow {
    name: string;
    touched: boolean;
}

@Component({
    selector: 'app-game-create',
    templateUrl: './game-create.html',
    styleUrl: './game-create.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameCreate {
    protected readonly quizzes = signal<QuizSummary[] | null>(null);
    protected readonly rows = signal<ParticipantRow[]>([{ name: '', touched: false }]);
    protected readonly maxParticipants = MAX_PARTICIPANTS;
    // Un champ n'affiche son problème qu'une fois saisi : une ligne vide neuve ou intacte reste sans message.
    protected readonly shownProblems = computed(() =>
        participantNameProblems(this.rows().map(row => row.name)).map((problem, index) => (this.rows()[index].touched ? problem : null)));
    protected readonly canAdd = computed(() => this.rows().length < MAX_PARTICIPANTS);
    protected readonly canRemove = computed(() => this.rows().length > MIN_PARTICIPANTS);

    constructor() {
        inject(QuizService).list()
            .pipe(takeUntilDestroyed())
            .subscribe(quizzes => this.quizzes.set(quizzes));
    }

    protected onAddClick(): void {
        this.rows.update(rows => [...rows, { name: '', touched: false }]);
    }

    protected onNameInput(index: number, event: Event): void {
        const { value } = event.target as HTMLInputElement;
        this.rows.update(rows => rows.map((row, position) => (position === index ? { name: value, touched: true } : row)));
    }

    protected onRemoveClick(index: number): void {
        this.rows.update(rows => rows.filter((_, position) => position !== index));
    }
}
