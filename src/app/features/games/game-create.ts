import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { QuizService, QuizSummary } from '../quizzes/quiz.service';
import { MAX_PARTICIPANTS, MIN_PARTICIPANTS, participantNameProblems } from './participant-names';

@Component({
    selector: 'app-game-create',
    templateUrl: './game-create.html',
    styleUrl: './game-create.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameCreate {
    protected readonly quizzes = signal<QuizSummary[] | null>(null);
    protected readonly participants = signal<string[]>(['']);
    protected readonly maxParticipants = MAX_PARTICIPANTS;
    protected readonly problems = computed(() => participantNameProblems(this.participants()));
    protected readonly canAdd = computed(() => this.participants().length < MAX_PARTICIPANTS);
    protected readonly canRemove = computed(() => this.participants().length > MIN_PARTICIPANTS);

    constructor() {
        inject(QuizService).list()
            .pipe(takeUntilDestroyed())
            .subscribe(quizzes => this.quizzes.set(quizzes));
    }

    protected onAddClick(): void {
        this.participants.update(names => [...names, '']);
    }

    protected onNameInput(index: number, event: Event): void {
        const { value } = event.target as HTMLInputElement;
        this.participants.update(names => names.map((name, position) => (position === index ? value : name)));
    }

    protected onRemoveClick(index: number): void {
        this.participants.update(names => names.filter((_, position) => position !== index));
    }
}
