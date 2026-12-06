import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ToastService } from '../../core/toast/toast.service';
import { levelDots } from '../questions/level-dots';
import { QuestionService, QuizBankQuestion } from '../questions/question.service';

const TOAST_DURATION = 4000;

@Component({
    selector: 'app-quiz-form',
    templateUrl: './quiz-form.html',
    styleUrl: './quiz-form.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuizForm {
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    // Les 100 questions les plus récentes ; `null` tant qu'elles ne sont pas arrivées : pas de formulaire avant la lecture (CA-1).
    protected readonly bank = signal<{ questions: QuizBankQuestion[]; total: number } | null>(null);
    protected readonly name = signal('');
    protected readonly levelDots = levelDots;

    constructor() {
        inject(QuestionService)
            .listForQuiz()
            .pipe(takeUntilDestroyed())
            .subscribe({ next: bank => this.bank.set(bank), error: () => this.onReadFailed() });
    }

    // Sans questions il n'y a rien à composer : retour à la liste, plutôt qu'un formulaire inutilisable (CA-4).
    private onReadFailed(): void {
        this.toast.add({ message: 'Les questions n\'ont pas pu être chargées', type: 'error', duration: TOAST_DURATION });
        void this.router.navigate(['/content/quizzes']);
    }
}
