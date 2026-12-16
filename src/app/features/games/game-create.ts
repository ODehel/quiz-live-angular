import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { QuizService, QuizSummary } from '../../core/quizzes/quiz.service';
import { Icon } from '../../shared/ui/icon/icon';
import { CreatedGame, GameStateService } from '../../core/game-state/game-state.service';
import { hubCodeOf } from '../../core/hub/hub-code';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { GameService } from '../../core/games/game.service';
import { cleanedName, MAX_PARTICIPANTS, MIN_PARTICIPANTS, ParticipantNameProblem, participantNameProblems } from './participant-names';

const PROBLEM_MESSAGES: Record<ParticipantNameProblem, string> = {
    EMPTY: 'Le nom est obligatoire',
    TOO_LONG: '50 caractères maximum',
    DUPLICATE: 'Ce nom est déjà utilisé',
};

interface ParticipantRow {
    name: string;
    touched: boolean;
}

@Component({
    selector: 'app-game-create',
    templateUrl: './game-create.html',
    styleUrl: './game-create.scss',
    imports: [Icon, RouterLink],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameCreate {
    private readonly quizService = inject(QuizService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly games = inject(GameService);
    private readonly gameState = inject(GameStateService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);

    protected readonly maxParticipants = MAX_PARTICIPANTS;
    protected readonly quizzes = signal<QuizSummary[] | null>(null);
    protected readonly quizzesFailed = signal(false);
    protected readonly selectedQuizId = signal<string | null>(null);
    protected readonly rows = signal<ParticipantRow[]>([{ name: '', touched: false }]);
    private readonly submitting = signal(false);

    private readonly problems = computed(() => participantNameProblems(this.rows().map(row => row.name)));
    // Un champ n'affiche son problème qu'une fois saisi : une ligne vide neuve ou intacte reste sans message.
    protected readonly messages = computed(() =>
        this.problems()
            .map((problem, index) => (problem !== null && this.rows()[index].touched ? PROBLEM_MESSAGES[problem] : null)));
    private readonly request = computed(() => {
        const quizId = this.selectedQuizId();
        const valid = this.problems().every(problem => problem === null);
        return quizId !== null && valid ? { quizId, names: this.rows().map(row => cleanedName(row.name)) } : null;
    });
    protected readonly canCreate = computed(() => this.request() !== null && !this.submitting());
    protected readonly canAdd = computed(() => this.rows().length < MAX_PARTICIPANTS);
    protected readonly canRemove = computed(() => this.rows().length > MIN_PARTICIPANTS);

    constructor() {
        this.loadQuizzes();
    }

    private loadQuizzes(): void {
        this.quizService.list()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: quizzes => {
                    this.quizzes.set(quizzes);
                    this.quizzesFailed.set(false);
                },
                error: () => this.quizzesFailed.set(true)
            });
    }

    protected async onCreateClick(): Promise<void> {
        const request = this.request();
        if (request === null || this.submitting()) return;
        this.submitting.set(true);
        try {
            this.gameState.initFromGame(await this.games.create(request.quizId, request.names));
            void this.router.navigate(['/pilot/lobby']);
        } catch (error) {
            await this.onCreateFailed(error);
        } finally {
            this.submitting.set(false);
        }
    }

    private async onCreateFailed(error: unknown): Promise<void> {
        switch (hubCodeOf(error)) {
            case 'ACTIVE_GAME_EXISTS':
                await this.showActiveGameError();
                break;
            case 'QUIZ_NOT_FOUND':
                this.showError('Le quiz sélectionné n\'existe plus');
                this.selectedQuizId.set(null);
                this.loadQuizzes();
                break;
            default:
                this.showError('La partie n\'a pas pu être créée');
        }
    }

    private async showActiveGameError(): Promise<void> {
        const message = 'Une partie est déjà en cours';
        const game = await this.games.getLatest().catch(() => null);
        if (game?.status === 'PENDING') {
            this.toast.add({ message, type: 'error', action: { label: 'Reprendre la partie', run: () => this.resume(game) } });
        } else {
            this.showError(message);
        }
    }

    // Le toast reste sans durée et survit à la navigation : un clic tardif ne doit pas écraser une partie déjà pilotée (décision #200).
    private resume(game: CreatedGame): void {
        if (this.gameState.isPiloting()) return;
        this.gameState.initFromGame(game);
        void this.router.navigate(['/pilot/lobby']);
    }

    private showError(message: string): void {
        this.toast.add({ message, type: 'error', duration: TOAST_DURATION });
    }

    protected onQuizChange(event: Event): void {
        this.selectedQuizId.set((event.target as HTMLSelectElement).value);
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
