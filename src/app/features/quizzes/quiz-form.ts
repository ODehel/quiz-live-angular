import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { QuestionService, QuizBankQuestion } from '../questions/question.service';

@Component({
    selector: 'app-quiz-form',
    templateUrl: './quiz-form.html',
    styleUrl: './quiz-form.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuizForm {
    // Les 100 questions les plus récentes ; `null` tant qu'elles ne sont pas arrivées : pas de formulaire avant la lecture (CA-1).
    protected readonly bank = signal<{ questions: QuizBankQuestion[]; total: number } | null>(null);
    protected readonly name = signal('');

    constructor() {
        inject(QuestionService)
            .listForQuiz()
            .pipe(takeUntilDestroyed())
            .subscribe(bank => this.bank.set(bank));
    }
}
