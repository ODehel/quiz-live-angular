import { ChangeDetectionStrategy, Component, computed, inject, Signal, signal } from "@angular/core";
import { toObservable, toSignal } from "@angular/core/rxjs-interop";
import { Router } from "@angular/router";
import { catchError, map, Observable, of, startWith, switchMap } from "rxjs";
import { activeGameRoute } from "../../core/game-state/active-game-route";
import { GAME_IN_PROGRESS_MESSAGE, GameInProgress } from "../../core/game-state/game-in-progress";
import { GameStateService, GameStatus } from "../../core/game-state/game-state.service";
import { comingQuestionIndex, questionProgress } from "../../core/game-state/question-progress";
import { WebSocketService } from "../../core/websocket/websocket.service";
import { Button } from "../../shared/ui/button/button";
import { Icon } from "../../shared/ui/icon/icon";
import { NewGameOpener } from "../../core/games/new-game-opener";
import { QuestionService } from "../../core/questions/question.service";
import { QuizService } from "../../core/quizzes/quiz.service";
import { GameView } from "../../core/games/game-view";
import { BuzzersCard } from "./buzzers-card";
import { LatestGame, LatestGames } from "./latest-games";

const SUBTITLE_NAMES = 3;

// Libellé français du statut dans la bannière (CA-6, décision #95). Copie locale des libellés de `StatusBadge`
// (`core/game-state/status-badge`), gardée même depuis le widget « Dernières parties » (`StatusBadge`, tranche 7) : dette dans `DEBTS.md`.
// Seuls les statuts de pilotage ont un libellé : `COMPLETED`, `IN_ERROR` et `null` n'affichent pas la bannière.
function bannerStatusLabel(status: GameStatus | null): string {
    switch (status) {
        case 'PENDING':
            return 'En attente';
        case 'OPEN':
        case 'QUESTION_TITLE':
        case 'QUESTION_OPEN':
        case 'QUESTION_BUZZED':
        case 'QUESTION_CLOSED':
            return 'En cours';
        default:
            return '';
    }
}

// Une métrique qui montre un total du hub.
interface TotalMetric {
    key: string;
    label: string;
    icon: string;
    total: Signal<number | null | undefined>;
}

function totalOf(count: Observable<number>): Signal<number | null | undefined> {
    return toSignal(count.pipe(catchError(() => of(null))));
}

@Component({
    selector: 'app-dashboard',
    templateUrl: './dashboard.html',
    imports: [Button, BuzzersCard, Icon, LatestGames],
    styleUrl: './dashboard.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Dashboard {
    private readonly gameState = inject(GameStateService);
    private readonly webSocket = inject(WebSocketService);
    private readonly newGame = inject(NewGameOpener);
    private readonly router = inject(Router);
    private readonly view = inject(GameView);
    private readonly quizzes = inject(QuizService);
    // La règle du clic de « Nouvelle partie » (CA-18, CA-29) donne aussi son aspect.
    protected readonly newGameLocked = inject(GameInProgress).isActive;
    protected readonly lockedMessage = GAME_IN_PROGRESS_MESSAGE;
    // Métriques REST (CA-2 à CA-5) : indépendantes de la socket, elles ne lisent ni `isDisconnected()` ni `buzzersKnown()`, et l'échec de l'une ne change rien aux autres.
    // `undefined` = le hub n'a pas répondu (indicateur de chargement) ; `null` = pas de total (échec de l'appel), le gabarit affiche `—`.
    private readonly playedGames = signal<number | null | undefined>(undefined);
    protected readonly totals: readonly TotalMetric[] = [
        { key: 'quizzes', label: 'Quiz', icon: 'book-open', total: totalOf(this.quizzes.count()) },
        { key: 'questions', label: 'Questions', icon: 'circle-help', total: totalOf(inject(QuestionService).count()) },
        { key: 'games', label: 'Parties jouées', icon: 'trophy', total: this.playedGames }
    ];
    // Tant que la liste est inconnue, `connectedBuzzers()` vaut `[]` comme pour « vide » : on ne l'affiche pas.
    // En « Déconnecté », la dernière liste est périmée : le dashboard l'ignore, le service la garde (CA-27).
    protected readonly buzzers = computed(() =>
        this.gameState.buzzersKnown() && !this.webSocket.isDisconnected() ? this.gameState.connectedBuzzers() : null);
    protected readonly buzzersCount = computed(() => this.buzzers()?.length ?? null);
    protected readonly buzzersSubtitle = computed(() => {
        const names = this.buzzers();
        if (names === null) return '';
        if (names.length === 0) return 'aucun connecté';
        const others = names.length - SUBTITLE_NAMES;
        const listed = names.slice(0, SUBTITLE_NAMES).join(', ');
        return others > 0 ? `${listed} +${others}` : listed;
    });

    // Bannière de partie active (CA-6, CA-7, CA-9) : elle suit `isPiloting()`, un `computed` du service, sans écouter la socket.
    // Absente en « Déconnecté » (CA-28) et tant que la liste des buzzers est inconnue (CA-31) : `buzzers()` est `null` dans ces deux cas.
    protected readonly showBanner = computed(() => this.gameState.isPiloting() && this.buzzers() !== null);
    protected readonly bannerStatus = computed(() => bannerStatusLabel(this.gameState.status()));
    // Quiz de la bannière (CA-6, décisions #91, #92, #93, #96 et #259) : un seul appel, lu au `quizId` de la partie, seulement quand la bannière est affichée.
    // `computed` ne notifie que si l'identifiant change : un changement de statut ou d'index ne relit pas le quiz. `switchMap` abandonne la lecture d'un ancien quiz,
    // et `startWith(null)` efface l'ancien nom et l'ancien total dès le changement d'identifiant.
    // Inconnu (lecture en cours, en échec, pas de `quizId`) : `null`, le gabarit affiche `—`, sans toast ni message.
    private readonly bannerQuizId = computed(() => (this.showBanner() ? this.gameState.state().quizId : null));
    private readonly bannerQuiz = toSignal(
        toObservable(this.bannerQuizId).pipe(
            switchMap(quizId => quizId === null
                ? of(null)
                : this.quizzes.getById(quizId).pipe(
                    map(quiz => ({ name: quiz.name, total: quiz.question_ids.length })),
                    catchError(() => of(null)),
                    startWith(null)))),
        { initialValue: null });
    protected readonly bannerQuizName = computed(() => this.bannerQuiz()?.name ?? null);
    // Progression (décisions #96, #260 et #352) : `—` seul en `PENDING` et tant que le total est inconnu ; sinon `Question N / total`.
    // En question, N est la question en cours ; en `OPEN`, la prochaine à lancer, l'état tenant la dernière jouée (décision #306).
    protected readonly bannerProgress = computed(() => {
        const status = this.gameState.status();
        if (status === 'PENDING') return '—';
        const { questionIndex } = this.gameState.state();
        const shown = status === 'OPEN' ? comingQuestionIndex(questionIndex) : (questionIndex ?? 0);
        return questionProgress(shown, this.bannerQuiz()?.total ?? null);
    });

    // Bannière de la dernière partie en erreur (CA-41) : lue de la liste REST, jamais de la socket, donc aussi en « Déconnecté ».
    // Elle n'a pas d'état propre : une partie plus récente, ou la suppression de celle-ci, la fait disparaître au prochain chargement.
    private readonly latestGame = signal<LatestGame | null>(null);
    protected readonly gameInError = computed(() => {
        const game = this.latestGame();
        return game?.status === 'IN_ERROR' ? game : null;
    });

    protected onLatestGame(game: LatestGame | null): void {
        this.latestGame.set(game);
    }

    protected onPlayedGames(total: number | null): void {
        this.playedGames.set(total);
    }

    protected onViewPartialResultsClick(game: LatestGame): void {
        void this.view.open(game.id, game.status);
    }

    protected onNewGameClick(): void {
        this.newGame.open();
    }

    protected onResumeClick(): void {
        void this.router.navigate([activeGameRoute(this.gameState.status())]);
    }
}
