import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ThemeList, ThemeService } from '../themes/theme.service';
import { QuestionType } from './question.service';

@Component({
    selector: 'app-question-form',
    templateUrl: './question-form.html',
    styleUrl: './question-form.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuestionForm {
    private readonly destroyRef = inject(DestroyRef);

    protected readonly themes = signal<ThemeList['themes']>([]);
    protected readonly type = signal<QuestionType>('MCQ');
    protected readonly choices = signal(['', '', '', '']);
    protected readonly answer = signal('');
    protected readonly level = signal(3);
    protected readonly timeLimit = signal(30);
    protected readonly points = signal(10);

    constructor() {
        inject(ThemeService).list()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(({ themes }) => this.themes.set(themes));
    }

    protected onTypeClick(type: QuestionType): void {
        this.type.set(type);
    }

    protected onChoiceInput(index: number, event: Event): void {
        const { value } = event.target as HTMLInputElement;
        this.choices.update(choices => choices.map((choice, position) => (position === index ? value : choice)));
    }

    protected onAnswerInput(event: Event): void {
        this.answer.set((event.target as HTMLInputElement).value);
    }
}
