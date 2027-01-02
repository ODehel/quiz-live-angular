import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, EMPTY, map, of, OperatorFunction } from 'rxjs';
import { hubCodeOf } from '../../core/hub/hub-code';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { levelDots } from '../../shared/domain/level-dots/level-dots';
import { QuestionService, QuestionType, QuizBankQuestion } from '../../core/questions/question.service';
import { ThemeService } from '../../core/themes/theme.service';
import { CreateQuizDto, QuizService } from '../../core/quizzes/quiz.service';
import { UnsavedChanges } from '../../core/unsaved-changes/unsaved-changes';
import { cleanedName, MIN_QUESTIONS, NAME_MAX_LENGTH, NAME_MIN_LENGTH, NameProblem, nameProblem } from '../../shared/domain/quiz-name/quiz-name';

const TYPE_CHOICES: { value: QuestionType | undefined; label: string }[] = [
    { value: undefined, label: 'Tous' },
    { value: 'MCQ', label: 'MCQ' },
    { value: 'SPEED', label: 'SPEED' }
];
const UNLISTED_TITLE = 'Question introuvable';
const NAME_TAKEN_MESSAGE = 'Ce nom existe déjà';

// Un seul message à la fois, dans l'ordre : longueur, majuscule, caractères (CA-14).
const NAME_MESSAGES: Record<NameProblem, string> = {
    BAD_LENGTH: `Le nom doit faire entre ${NAME_MIN_LENGTH} et ${NAME_MAX_LENGTH} caractères`,
    NO_CAPITAL: 'Le nom doit commencer par une majuscule',
    BAD_CHARACTERS: 'Lettres, chiffres, espaces, apostrophes et tirets seulement ; le nom finit par une lettre ou un chiffre',
};

@Component({
    selector: 'app-quiz-form',
    templateUrl: './quiz-form.html',
    styleUrl: './quiz-form.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink]
})
export class QuizForm {
    private readonly quizzes = inject(QuizService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    // Présent : mode édition ; absent : création (US-ANG-011, `new` est déclarée avant `:id`).
    private readonly quizId = inject(ActivatedRoute).snapshot.paramMap.get('id');
    protected readonly editing = this.quizId !== null;
    // Toutes les questions du hub ; `null` tant qu'elles ne sont pas arrivées : pas de formulaire avant la lecture (CA-1).
    protected readonly bank = signal<QuizBankQuestion[] | null>(null);
    // Les thèmes du hub, pour le filtre de la banque ; vide si leur lecture échoue : filtrer est un confort, pas un passage obligé (CA-31).
    protected readonly themes = signal<{ id: string; name: string }[]>([]);
    protected readonly typeChoices = TYPE_CHOICES;
    // Ces filtres ne masquent que la banque : ils ne touchent jamais à la sélection (CA-31).
    protected readonly themeFilter = signal('');
    protected readonly typeFilter = signal<QuestionType | undefined>(undefined);
    protected readonly visibleBank = computed(() =>
        this.bank()?.filter(question =>
            (this.themeFilter() === '' || question.themeId === this.themeFilter())
            && (this.typeFilter() === undefined || question.type === this.typeFilter())) ?? []);
    protected readonly name = signal('');
    // Le champ n'affiche son erreur qu'une fois touché (CA-14).
    private readonly nameTouched = signal(false);
    // Un clic sur le bouton d'envoi montre toutes les erreurs d'un coup (CA-10, CA-14, CA-15).
    private readonly submitted = signal(false);
    // Le hub a refusé le nom saisi (`409 QUIZ_ALREADY_EXISTS`) : vrai jusqu'à la prochaine frappe dans le nom (CA-17).
    private readonly nameTaken = signal(false);
    private submitting = false;
    protected readonly nameMessage = computed(() => {
        const problem = nameProblem(this.name());
        if (this.nameTaken()) return NAME_TAKEN_MESSAGE;
        return (this.nameTouched() || this.submitted()) && problem !== null ? NAME_MESSAGES[problem] : null;
    });
    protected readonly levelDots = levelDots;
    protected readonly minQuestions = MIN_QUESTIONS;
    // Source de vérité de l'ordre du quiz (CA-9) : le panneau « Questions du quiz » en est dérivé, jamais lu depuis le DOM.
    protected readonly selectedQuestionIds = signal<string[]>([]);

    protected readonly count = computed(() => this.selectedQuestionIds().length);
    protected readonly counterState = computed(() => {
        if (this.count() >= MIN_QUESTIONS) return 'success';
        return this.submitted() ? 'error' : 'neutral';
    });

    // Le quiz tel que le hub le reçoit, ou `null` tant que le nom est invalide ou que le minimum de questions n'est pas atteint (CA-15, CA-16).
    private readonly request = computed<CreateQuizDto | null>(() => {
        if (nameProblem(this.name()) !== null || this.count() < MIN_QUESTIONS) return null;
        return { name: cleanedName(this.name()), question_ids: this.selectedQuestionIds() };
    });

    // Une question du quiz que le hub n'a pas listée reste dans la sélection, au titre inconnu : jamais retirée en silence (CA-11).
    protected readonly selectedQuestions = computed(() => {
        const byId = new Map(this.bank()?.map(question => [question.id, question]));
        return this.selectedQuestionIds().map(id => byId.get(id) ?? { id, title: UNLISTED_TITLE, type: null });
    });

    // Ce que la garde de sortie protège (CA-30).
    readonly unsavedChanges = new UnsavedChanges(() => [this.name(), this.selectedQuestionIds()]);

    constructor() {
        // En édition, rien ne s'affiche avant les deux lectures : un formulaire vide serait trompeur (CA-2).
        combineLatest({
            bank: inject(QuestionService).listForQuiz().pipe(this.abortOnFailure('Les questions n\'ont pas pu être chargées')),
            themes: inject(ThemeService).list().pipe(map(({ themes }) => themes), catchError(() => of([]))),
            quiz: this.quizId === null ? of(null) : this.quizzes.getById(this.quizId).pipe(this.abortOnFailure('Le quiz n\'a pas pu être ouvert'))
        })
            .pipe(takeUntilDestroyed())
            .subscribe({
                next: ({ bank, themes, quiz }) => {
                    this.themes.set(themes.map(({ id, name }) => ({ id, name })));
                    if (quiz !== null) {
                        this.name.set(quiz.name);
                        this.selectedQuestionIds.set(quiz.question_ids);
                        this.unsavedChanges.settle();
                    }
                    this.bank.set(bank);
                },
            });
    }

    // Sans l'une des deux lectures il n'y a rien à composer : retour à la liste, avec le message de la lecture qui a échoué, plutôt qu'un formulaire vide ou inutilisable (CA-3, CA-4).
    private abortOnFailure<T>(message: string): OperatorFunction<T, T> {
        return catchError(() => {
            this.toast.error(message);
            void this.router.navigate(['/content/quizzes']);
            return EMPTY;
        });
    }

    protected onThemeFilterChange(value: string): void {
        this.themeFilter.set(value);
    }

    protected onTypeFilterChange(value: QuestionType | undefined): void {
        this.typeFilter.set(value);
    }

    protected isSelected(id: string): boolean {
        return this.selectedQuestionIds().includes(id);
    }

    // Cocher ajoute à la fin (ordre des clics) ; décocher retire et laisse l'ordre relatif des autres (CA-7).
    protected onToggle(id: string): void {
        this.selectedQuestionIds.update(ids => (ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id]));
    }

    // Échange la question avec sa voisine ; les boutons désactivés aux deux bouts empêchent de sortir du tableau (CA-8, CA-9).
    protected onMove(index: number, offset: -1 | 1): void {
        this.selectedQuestionIds.update(ids => {
            const moved = [...ids];
            [moved[index], moved[index + offset]] = [moved[index + offset], moved[index]];
            return moved;
        });
    }

    protected onNameInput(event: Event): void {
        this.name.set((event.target as HTMLInputElement).value);
        this.nameTouched.set(true);
        this.nameTaken.set(false);
    }

    // La garde de sortie demande confirmation si la composition serait perdue (CA-25, CA-30).
    protected onCancel(): void {
        void this.router.navigate(['/content/quizzes']);
    }

    protected async onSubmit(): Promise<void> {
        this.submitted.set(true);
        const request = this.request();
        if (request === null || this.submitting) return;
        this.submitting = true;
        try {
            await this.save(request);
            this.unsavedChanges.settle();
            this.toast.add({ message: this.editing ? 'Quiz mis à jour' : 'Quiz créé', type: 'success', duration: TOAST_DURATION });
            void this.router.navigate(['/content/quizzes']);
        } catch (error) {
            this.onSaveFailed(error);
        } finally {
            this.submitting = false;
        }
    }

    // Création : `POST` ; édition : `PUT` du quiz entier, même sans modification (CA-16, CA-21).
    private save(request: CreateQuizDto): Promise<void> {
        return this.quizId === null ? this.quizzes.create(request) : this.quizzes.update(this.quizId, request);
    }

    // Le formulaire reste ouvert dans tous les cas : rien de ce qui a été composé n'est perdu (CA-17 à CA-19, CA-23, CA-24).
    private onSaveFailed(error: unknown): void {
        const code = hubCodeOf(error);
        if (code === 'QUIZ_ALREADY_EXISTS') {
            this.nameTaken.set(true);
        } else if (code === 'QUESTION_NOT_FOUND') {
            this.toast.error('Une question du quiz n\'existe plus, rechargez la page');
        } else {
            this.toast.error('Erreur serveur, réessayez');
        }
    }
}
