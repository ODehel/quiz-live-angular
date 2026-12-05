import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ThemeList, ThemeService } from '../themes/theme.service';
import { AnswerProblem, answerProblem, ChoiceProblem, choiceProblems, TitleProblem, titleProblem } from './question-fields';
import { QuestionType } from './question.service';

const THEME_MESSAGE = 'Le thème est obligatoire';

const TITLE_MESSAGES: Record<TitleProblem, string> = {
    TOO_SHORT: 'Le titre doit faire au moins 10 caractères',
    TOO_LONG: 'Le titre doit faire 250 caractères au plus',
    NO_CAPITAL: 'Le titre doit commencer par une majuscule',
};

const ANSWER_MESSAGES: Record<AnswerProblem | ChoiceProblem, string> = {
    EMPTY: 'Ce champ est obligatoire',
    TOO_LONG: '40 caractères maximum',
    DUPLICATE: 'Les choix doivent être uniques',
};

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
    protected readonly themeId = signal('');
    protected readonly title = signal('');
    protected readonly choices = signal(['', '', '', '']);
    // La bonne réponse est la ligne cochée, pas une copie de son texte : elle suit la valeur du choix modifié (CA-21).
    protected readonly correctIndex = signal(0);
    protected readonly answer = signal('');
    protected readonly level = signal(3);
    protected readonly timeLimit = signal(30);
    protected readonly points = signal(10);

    // Un champ n'affiche son erreur qu'une fois touché, ou après un clic sur « Créer la question » qui les montre toutes (CA-26).
    private readonly touched = signal<ReadonlySet<string>>(new Set());
    private readonly submitted = signal(false);

    protected readonly messages = computed(() => {
        const shown = (field: string) => this.submitted() || this.touched().has(field);
        const titleIssue = titleProblem(this.title());
        const answerIssue = answerProblem(this.answer());
        return {
            theme: shown('theme') && this.themeId() === '' ? THEME_MESSAGE : null,
            title: shown('title') && titleIssue !== null ? TITLE_MESSAGES[titleIssue] : null,
            choices: choiceProblems(this.choices()).map((problem, index) =>
                shown(`choice-${index}`) && problem !== null ? ANSWER_MESSAGES[problem] : null),
            answer: shown('answer') && answerIssue !== null ? ANSWER_MESSAGES[answerIssue] : null,
        };
    });

    constructor() {
        inject(ThemeService).list()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(({ themes }) => this.themes.set(themes));
    }

    protected onTypeClick(type: QuestionType): void {
        this.type.set(type);
    }

    protected onThemeChange(event: Event): void {
        this.themeId.set((event.target as HTMLSelectElement).value);
        this.touch('theme');
    }

    protected onTitleInput(event: Event): void {
        this.title.set((event.target as HTMLTextAreaElement).value);
        this.touch('title');
    }

    protected onChoiceInput(index: number, event: Event): void {
        const { value } = event.target as HTMLInputElement;
        this.choices.update(choices => choices.map((choice, position) => (position === index ? value : choice)));
        this.touch(`choice-${index}`);
    }

    protected onCorrectChange(index: number): void {
        this.correctIndex.set(index);
    }

    protected onAnswerInput(event: Event): void {
        this.answer.set((event.target as HTMLInputElement).value);
        this.touch('answer');
    }

    protected onSubmit(): void {
        this.submitted.set(true);
    }

    private touch(field: string): void {
        this.touched.update(touched => new Set(touched).add(field));
    }
}
