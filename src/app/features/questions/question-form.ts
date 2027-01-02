import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { hubCodeOf } from '../../core/hub/hub-code';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { ThemeList, ThemeService } from '../../core/themes/theme.service';
import { UnsavedChanges } from '../../core/unsaved-changes/unsaved-changes';
import { LEVEL_BOUNDS, levelDots } from '../../shared/domain/level-dots/level-dots';
import { Icon } from '../../shared/ui/icon/icon';
import { QuestionMedia } from './question-media';
import { QuestionDraft, QuestionPreview } from './question-preview';
import { SectionHeader } from './section-header';
import { rangeFill } from './range-fill';
import { ANSWER_MAX_LENGTH, AnswerProblem, answerProblem, ChoiceProblem, choiceProblems, cleanedTitle, TITLE_MAX_LENGTH, TITLE_MIN_LENGTH, TitleProblem, titleProblem, TIME_LIMIT_BOUNDS, POINTS_BOUNDS } from './question-fields';
import { CreateQuestionDto, QuestionContent, QuestionService, QuestionType } from '../../core/questions/question.service';

type Choices = NonNullable<CreateQuestionDto['choices']>;

// Bornes du hub (CA-24, CA-25 ; celles du niveau, CA-23, dans level-dots) : celles de chaque curseur, de ses repères et de son remplissage (CA-42).

// Aucune ligne cochée : la valeur que rend aussi `indexOf` quand rien ne correspond.
const NO_CHOICE = -1;

// Ce que dit chaque carte de type (CA-47) ; le hub impose 4 propositions, la maquette en disait « 2 à 6 ».
const TYPE_DESCRIPTIONS: Record<QuestionType, string> = {
    MCQ: '4 propositions, le maître de jeu valide la bonne réponse après le vote des joueurs.',
    SPEED: 'Le premier joueur qui buzze a la main pour répondre oralement.',
};

const THEME_MESSAGE = 'Le thème est obligatoire';
const TITLE_TAKEN_MESSAGE = 'Ce titre existe déjà';
const CORRECT_MESSAGE = 'Choisissez la bonne réponse';

const TITLE_MESSAGES: Record<TitleProblem, string> = {
    TOO_SHORT: `Le titre doit faire au moins ${TITLE_MIN_LENGTH} caractères`,
    TOO_LONG: `Le titre doit faire ${TITLE_MAX_LENGTH} caractères au plus`,
    NO_CAPITAL: 'Le titre doit commencer par une majuscule',
};

const ANSWER_MESSAGES: Record<AnswerProblem | ChoiceProblem, string> = {
    EMPTY: 'Ce champ est obligatoire',
    TOO_LONG: `${ANSWER_MAX_LENGTH} caractères maximum`,
    DUPLICATE: 'Les choix doivent être uniques',
};

@Component({
    selector: 'app-question-form',
    templateUrl: './question-form.html',
    imports: [Icon, QuestionMedia, QuestionPreview, RouterLink, SectionHeader],
    styleUrl: './question-form.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuestionForm {
    private readonly destroyRef = inject(DestroyRef);
    private readonly questions = inject(QuestionService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    // `/content/questions/:id` ouvre cette question en édition ; `/content/questions/new` n'a pas d'identifiant : création.
    protected readonly questionId = inject(ActivatedRoute).snapshot.paramMap.get('id');

    protected readonly typeDescriptions = TYPE_DESCRIPTIONS;
    protected readonly editing = this.questionId !== null;
    // Une question en édition n'affiche pas de formulaire avant d'être lue : un formulaire vide tromperait (CA-15).
    protected readonly ready = signal(this.questionId === null);
    // `null` tant que le hub n'a pas répondu (CA-58).
    protected readonly themes = signal<ThemeList['themes'] | null>(null);
    // En création seulement : en édition, un échec renvoie à la liste (CA-15).
    protected readonly themesFailed = signal(false);
    protected readonly themesLoading = computed(() => this.themes() === null && !this.themesFailed());
    protected readonly type = signal<QuestionType>('MCQ');
    protected readonly themeId = signal('');
    protected readonly title = signal('');
    // L'énoncé tel que le hub le tient : le titre de la page d'une question en édition ne suit pas la frappe (CA-45).
    protected readonly savedTitle = signal('');
    protected readonly choices = signal<Choices>(['', '', '', '']);
    // La bonne réponse est la ligne cochée, pas une copie de son texte : elle suit la valeur du choix modifié (CA-21).
    protected readonly correctIndex = signal(NO_CHOICE);
    private readonly noCorrectChoice = computed(() => this.correctIndex() === NO_CHOICE);
    protected readonly answer = signal('');
    protected readonly level = signal(3);
    protected readonly timeLimit = signal(30);
    protected readonly points = signal(10);
    // Les médias que la question tient déjà (CA-34) ; `questionId` est nul en création, où les zones restent grisées (CA-33).
    protected readonly imagePath = signal<string | null>(null);
    protected readonly audioPath = signal<string | null>(null);

    // Un champ n'affiche son erreur qu'une fois touché, ou après un clic sur le bouton d'envoi qui les montre toutes (CA-26).
    private readonly touched = signal<ReadonlySet<string>>(new Set());
    private readonly submitted = signal(false);
    private submitting = false;
    // Le hub a refusé le titre saisi (`409 QUESTION_ALREADY_EXISTS`) : vrai jusqu'à la prochaine frappe dans le titre (CA-28).
    private readonly titleTaken = signal(false);

    // Tant que la question n'est pas lue, la page n'a pas encore son énoncé : un titre vide n'est pas un titre.
    protected readonly heading = computed(() => {
        if (!this.editing) return 'Nouvelle question';
        return this.savedTitle() === '' ? 'Modifier la question' : this.savedTitle();
    });
    protected readonly titleCounter = computed(() => `${this.title().length} / ${TITLE_MAX_LENGTH} caractères`);
    // Ligne d'aide sous les propositions (CA-49) : leur nombre est celui du hub, la lettre est celle de la ligne cochée.
    protected readonly choicesInfo = computed(() => {
        const count = `${this.choices().length} propositions`;
        return this.noCorrectChoice() ? `${count} · aucune réponse correcte choisie` : `${count} · 1 réponse correcte (${this.letterOf(this.correctIndex())})`;
    });

    protected readonly levelDots = computed(() => levelDots(this.level()));
    protected readonly levelBounds = LEVEL_BOUNDS;
    protected readonly timeLimitBounds = TIME_LIMIT_BOUNDS;
    protected readonly pointsBounds = POINTS_BOUNDS;
    // Remplissage de la piste de chaque curseur jusqu'à sa valeur (CA-42).
    protected readonly levelFill = computed(() => rangeFill(this.level(), LEVEL_BOUNDS));
    protected readonly timeLimitFill = computed(() => rangeFill(this.timeLimit(), TIME_LIMIT_BOUNDS));
    protected readonly pointsFill = computed(() => rangeFill(this.points(), POINTS_BOUNDS));

    // Dite au clic seulement : avant, ne rien avoir coché n'est pas encore une erreur.
    private readonly correctMessage = computed(() => this.submitted() && this.noCorrectChoice() ? CORRECT_MESSAGE : null);

    protected readonly messages = computed(() => {
        const shown = (field: string) => this.submitted() || this.touched().has(field);
        const titleIssue = titleProblem(this.title());
        const answerIssue = answerProblem(this.answer());
        return {
            theme: shown('theme') && this.themeId() === '' ? THEME_MESSAGE : null,
            title: this.titleTaken() ? TITLE_TAKEN_MESSAGE : shown('title') && titleIssue !== null ? TITLE_MESSAGES[titleIssue] : null,
            choices: choiceProblems(this.choices()).map((problem, index) =>
                shown(`choice-${index}`) && problem !== null ? ANSWER_MESSAGES[problem] : null),
            correct: this.correctMessage(),
            answer: shown('answer') && answerIssue !== null ? ANSWER_MESSAGES[answerIssue] : null,
        };
    });

    // Les messages affichés sous le sélecteur, dans leur ordre (CA-40, CA-59).
    protected readonly themeDescription = computed(() => {
        const ids = [this.themesFailed() ? 'question-themes-load-error' : null, this.messages().theme !== null ? 'question-theme-error' : null];
        return ids.filter(id => id !== null).join(' ') || null;
    });

    // La question telle qu'elle est saisie, valide ou non : ce que montre l'aperçu (CA-52).
    protected readonly draft = computed((): QuestionDraft => ({
        type: this.type(),
        theme: this.themes()?.find(({ id }) => id === this.themeId())?.name ?? null,
        title: this.title(),
        choices: this.choices(),
        correctIndex: this.noCorrectChoice() ? null : this.correctIndex(),
        answer: this.answer(),
        timeLimit: this.timeLimit(),
        points: this.points(),
        hasImage: this.imagePath() !== null,
        hasAudio: this.audioPath() !== null,
    }));

    // La question telle que le hub la reçoit, ou `null` tant qu'un champ du type choisi est en erreur : seul le type choisi compte (CA-26, CA-27).
    private readonly request = computed<CreateQuestionDto | null>(() => {
        const base = { theme_id: this.themeId(), title: cleanedTitle(this.title()), level: this.level(), time_limit: this.timeLimit(), points: this.points() };
        if (base.theme_id === '' || titleProblem(this.title()) !== null) return null;
        if (this.type() === 'SPEED') {
            return answerProblem(this.answer()) === null ? { ...base, type: 'SPEED', correct_answer: this.answer().trim() } : null;
        }
        if (choiceProblems(this.choices()).some(problem => problem !== null)) return null;
        if (this.noCorrectChoice()) return null;
        const choices = this.choices().map(choice => choice.trim()) as Choices;
        return { ...base, type: 'MCQ', choices, correct_answer: choices[this.correctIndex()] };
    });

    // Ce que la garde de sortie protège (CA-61) ; les médias n'y sont pas, ils partent au hub dès qu'ils sont choisis.
    readonly unsavedChanges = new UnsavedChanges(() => [
        this.type(), this.themeId(), this.title(), this.choices(), this.correctIndex(), this.answer(), this.level(), this.timeLimit(), this.points()
    ]);

    constructor() {
        const themes = inject(ThemeService).list();
        if (this.questionId === null) {
            themes
                .pipe(takeUntilDestroyed(this.destroyRef))
                .subscribe({
                    next: list => this.themes.set(list.themes),
                    error: () => this.themesFailed.set(true)
                });
        } else {
            forkJoin({ list: themes, question: this.questions.read(this.questionId) })
                .pipe(takeUntilDestroyed(this.destroyRef))
                .subscribe({
                    next: ({ list, question }) => {
                        this.themes.set(list.themes);
                        this.fill(question);
                        this.ready.set(true);
                    },
                    error: () => this.onReadFailed()
                });
        }
    }

    private onReadFailed(): void {
        this.toast.error('La question n\'a pas pu être ouverte');
        void this.router.navigate(['/content/questions']);
    }

    private fill(question: QuestionContent): void {
        this.type.set(question.type);
        this.themeId.set(question.themeId);
        this.title.set(question.title);
        this.savedTitle.set(question.title);
        if (question.choices === undefined) {
            this.answer.set(question.correctAnswer);
        } else {
            this.choices.set(question.choices);
            this.correctIndex.set(question.choices.indexOf(question.correctAnswer));
        }
        this.level.set(question.level);
        this.timeLimit.set(question.timeLimit);
        this.points.set(question.points);
        this.imagePath.set(question.imagePath);
        this.audioPath.set(question.audioPath);
        this.unsavedChanges.settle();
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
        this.titleTaken.set(false);
        this.touch('title');
    }

    protected onChoiceInput(index: number, event: Event): void {
        const { value } = event.target as HTMLInputElement;
        this.choices.update(choices => choices.map((choice, position) => (position === index ? value : choice)) as Choices);
        this.touch(`choice-${index}`);
    }

    protected letterOf(index: number): string {
        return 'ABCD'[index];
    }

    protected onCorrectChange(index: number): void {
        this.correctIndex.set(index);
    }

    protected onAnswerInput(event: Event): void {
        this.answer.set((event.target as HTMLInputElement).value);
        this.touch('answer');
    }

    protected onLevelInput(event: Event): void {
        this.level.set(Number((event.target as HTMLInputElement).value));
    }

    protected onTimeLimitInput(event: Event): void {
        this.timeLimit.set(Number((event.target as HTMLInputElement).value));
    }

    protected onPointsInput(event: Event): void {
        this.points.set(Number((event.target as HTMLInputElement).value));
    }

    // La garde de sortie demande confirmation si la saisie serait perdue (CA-50, CA-61).
    protected onCancel(): void {
        void this.router.navigate(['/content/questions']);
    }

    protected async onSubmit(): Promise<void> {
        this.submitted.set(true);
        const request = this.request();
        if (request === null || this.submitting) return;
        this.submitting = true;
        try {
            await (this.questionId === null ? this.questions.create(request) : this.questions.update(this.questionId, request));
            this.unsavedChanges.settle();
            this.toast.add({ message: this.editing ? 'Question mise à jour' : 'Question créée', type: 'success', duration: TOAST_DURATION });
            void this.router.navigate(['/content/questions']);
        } catch (error) {
            this.onSaveFailed(error);
        } finally {
            this.submitting = false;
        }
    }

    private onSaveFailed(error: unknown): void {
        if (hubCodeOf(error) === 'QUESTION_ALREADY_EXISTS') {
            this.titleTaken.set(true);
        } else {
            this.toast.error('Erreur serveur, réessayez');
        }
    }

    private touch(field: string): void {
        this.touched.update(touched => new Set(touched).add(field));
    }
}
