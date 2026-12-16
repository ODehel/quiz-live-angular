import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { OutboundMessage, WebSocketService } from '../../core/websocket/websocket.service';
import { Icon } from '../../shared/ui/icon/icon';
import { GameCancellation } from '../../core/games/game-cancellation';
import { QuestionService } from '../../core/questions/question.service';
import { QuizService } from '../../core/quizzes/quiz.service';
import { ThemeService } from '../../core/themes/theme.service';
import { Chrono } from './chrono';
import { McqControl } from './mcq-control';
import { PilotHeader } from './pilot-header';
import { PlayerList } from './player-list';
import { isQuestionStatus } from './question-status';
import { Ranking } from './ranking';
import { SoundPanel } from './sound-panel';
import { SpeedControl } from './speed-control';

// Les refus qui répondent à un son du panneau, jamais à une commande de partie (US-ANG-005 CA-14, CA-19).
const SOUND_REFUSALS = new Map([
  // Un son système : cas théoriquement impossible, géré défensivement (US-ANG-005 CA-14).
  ['UNKNOWN_SYSTEM_SOUND', 'Son système inconnu du serveur'],
  // Le jingle a pu être supprimé entre la lecture du panneau et l'envoi (US-ANG-005 CA-19).
  ['SOUND_NOT_FOUND', 'Jingle introuvable sur le serveur'],
]);
const REFUSALS = new Map([
  ['ANSWERS_PENDING', 'Des joueurs n\'ont pas encore répondu'],
  ['INVALID_STATE', 'Cette action n\'est pas possible dans l\'état actuel de la partie'],
  ...SOUND_REFUSALS,
]);
const UNKNOWN_REFUSAL = 'Le hub a refusé la commande';
// Le refus du classement porte son propre texte : le maître n'a rien d'autre à comprendre de « l'état actuel » (CA-40).
const RANKING_REFUSAL = 'Classement indisponible dans cet état';

@Component({
  selector: 'app-play',
  imports: [Chrono, Icon, McqControl, NgTemplateOutlet, PilotHeader, PlayerList, Ranking, SoundPanel, SpeedControl],
  templateUrl: './play.html',
  styleUrl: './play.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-ambient]': 'ambient()', '[attr.data-buzzer]': 'ambientBuzzer()' },
})
export class Play {
  protected readonly gameState = inject(GameStateService);
  private readonly hub = inject(WebSocketService);
  private readonly toast = inject(ToastService);
  private readonly quizzes = inject(QuizService);
  private readonly cancellation = inject(GameCancellation);
  private readonly questions = inject(QuestionService);
  private readonly themes = inject(ThemeService);
  private readonly router = inject(Router);
  // `quizId` est posé par `initFromGame` : `activeGameGuard` n'ouvre la route qu'en partie.
  // Le quiz est lu une fois à l'entrée en jeu (#92, #138) : son nombre de questions est le total, ses `question_ids` donnent la question en cours.
  // Son nom et son nombre de questions résument le quiz avant la première question (décision #217) ; sans lecture, pas de résumé.
  private readonly quiz = toSignal(
    this.quizzes.getById(this.gameState.state().quizId!).pipe(catchError(() => of(null))),
    { initialValue: null },
  );
  private readonly questionIds = computed(() => this.quiz()?.question_ids ?? null);
  protected readonly total = computed(() => this.questionIds()?.length ?? null);
  // Le nom du quiz pour la barre du classement intermédiaire (#278) ; `null` sans lecture.
  protected readonly quizName = computed(() => this.quiz()?.name ?? null);
  // Aucune question jouée : le bouton lance la première (CA-5), le résumé dit ce que le maître lance.
  protected readonly beforeFirstQuestion = computed(() => this.gameState.state().questionIndex === null);
  protected readonly quizSummary = computed(() => {
    const quiz = this.quiz();
    return quiz === null ? null : { name: quiz.name, count: `${quiz.question_ids.length} ${quiz.question_ids.length === 1 ? 'question' : 'questions'}` };
  });
  // La question en cours dans le quiz : `question_index` est l'indice de `question_ids` (#138). Rien avant la première question ni tant que le quiz est inconnu.
  private readonly questionId = computed(() => {
    const { questionType, questionIndex } = this.gameState.state();
    return questionType !== null && questionIndex !== null ? (this.questionIds()?.[questionIndex] ?? null) : null;
  });
  // La question lue porte son id : celle d'une question précédente n'est jamais montrée pour la suivante, le temps de sa lecture (CA-53).
  // Un échec de lecture ne montre rien : la question reste jouable. Le thème se lit ensuite ; tant qu'il est inconnu, les points se montrent seuls.
  private readonly loadedQuestion = toSignal(
    toObservable(this.questionId).pipe(
      switchMap(id =>
        id === null
          ? of(null)
          : this.questions.getById(id).pipe(
              switchMap(question =>
                this.themes.getById(question.theme_id).pipe(
                  map(({ name }) => name),
                  catchError(() => of(null)),
                  startWith(null),
                  map(theme => ({ id, question, theme })),
                ),
              ),
              catchError(() => of(null)),
            ),
      ),
    ),
    { initialValue: null },
  );
  private readonly currentQuestion = computed(() => {
    const loaded = this.loadedQuestion();
    return loaded !== null && loaded.id === this.questionId() ? loaded : null;
  });
  // Seule `SpeedControl` la montre (décision #138).
  protected readonly expectedAnswer = computed(() => this.currentQuestion()?.question.correct_answer ?? null);
  protected readonly theme = computed(() => this.currentQuestion()?.theme ?? null);
  protected readonly points = computed(() => this.currentQuestion()?.question.points ?? null);
  // La question en jeu, pour l'en-tête et la jauge (CA-51, CA-54) : `question_title` ou `question_open` en a posé le type, l'index et `time_limit`.
  // Rien en `OPEN` (avant ou entre deux questions) : l'écran est inchangé.
  protected readonly question = computed(() => {
    const { status, questionType, questionIndex, timeLimit, remainingSeconds } = this.gameState.state();
    if (!isQuestionStatus(status) || questionType === null || questionIndex === null || timeLimit === null) return null;
    // `remaining_seconds`, de `buzz_unlocked`, remplace le temps de départ (#141).
    return { status, questionType, questionIndex, timeLimit, seconds: remainingSeconds ?? timeLimit };
  });
  // La question qui suit celle en cours, par son numéro (`question_index + 2`, décision #260) ; aucune à la dernière ni tant que le total est inconnu (CA-61).
  protected readonly nextQuestion = computed(() => {
    const total = this.total();
    const { questionIndex } = this.gameState.state();
    if (total === null || questionIndex === null || questionIndex + 1 >= total) return null;
    return questionIndex + 2;
  });
  // Le fond ambiant de la question (CA-62, design system § 4) : violet en MCQ, magenta en SPEED, couleur du buzzeur au buzz, vert une fois la question close ;
  // aucun entre deux questions (le fond général du design system).
  protected readonly ambient = computed(() => {
    const question = this.question();
    if (question === null) return null;
    if (question.status === 'QUESTION_CLOSED') return 'corrected';
    if (question.status === 'QUESTION_BUZZED') return 'buzzed';
    return question.questionType === 'MCQ' ? 'mcq' : 'speed';
  });
  // Au buzz, le fond ambiant prend la couleur du buzzer du buzzeur (design system § 4, CA-70).
  protected readonly ambientBuzzer = computed(() => (this.ambient() === 'buzzed' ? (this.gameState.state().currentBuzzer?.order ?? null) : null));
  // La scène des maquettes pendant une question, jusqu'au retour en `OPEN` : MCQ (CA-57 à CA-61) ou SPEED (CA-66 à CA-69) ; aucune entre deux questions.
  protected readonly scene = computed(() => (this.gameState.status() === 'OPEN' ? null : this.gameState.state().questionType));
  // Un clic attend la réponse du hub, qui change toujours le statut ; le statut qui change remet l'attente à faux (CA-10).
  protected readonly waiting = linkedSignal({ source: this.gameState.status, computation: () => false });

  protected readonly abandoning = signal(false);
  // Le classement se montre entre deux questions seulement : une question corrigée, ou l'attente de la suivante une fois une question jouée (CA-35, décision #218).
  protected readonly canShowRanking = computed(() => {
    const status = this.gameState.status();
    return status === 'QUESTION_CLOSED' || (status === 'OPEN' && this.gameState.state().questionIndex !== null);
  });
  // La dernière commande envoyée : un refus `INVALID_STATE` répond à elle seule (le hub ne cite pas la commande refusée).
  private lastCommand: OutboundMessage['type'] | null = null;

  constructor() {
    // La fin de partie vient de `game_completed` : `COMPLETED` est posé localement (CA-6, CA-22, décision #136).
    effect(() => {
      if (this.gameState.status() === 'COMPLETED') void this.router.navigate(['/pilot/results']);
    });
    this.gameState.hubErrors$.pipe(takeUntilDestroyed()).subscribe(code => {
      // Le refus d'un son répond au son : une commande de partie en attente le reste.
      if (!SOUND_REFUSALS.has(code)) this.waiting.set(false);
      this.toast.add({ message: this.refusalText(code), type: 'error', duration: TOAST_DURATION });
    });
  }

  protected triggerTitle(): void {
    this.send({ type: 'trigger_title' });
  }

  protected triggerChoices(): void {
    this.send({ type: 'trigger_choices' });
  }

  protected triggerCorrection(): void {
    this.send({ type: 'trigger_correction' });
  }

  protected validateAnswer(): void {
    this.send({ type: 'validate_answer' });
  }

  protected invalidateAnswer(): void {
    this.send({ type: 'invalidate_answer' });
  }

  protected triggerNext(): void {
    // Le hub ne répond pas à cette commande (#135) : le changement local de statut est la réponse, il n'y a rien à attendre.
    this.gameState.beginNextQuestion();
    this.post({ type: 'trigger_next_question' });
  }

  // Sans attente : le classement ne change pas le statut, rien ne remettrait l'attente à faux (CA-36).
  protected showRanking(): void {
    this.post({ type: 'trigger_intermediate_ranking' });
  }

  protected async onAbandonClick(): Promise<void> {
    const gameId = this.gameState.state().gameId;
    if (gameId === null) return;
    this.abandoning.set(true);
    const abandoned = await this.cancellation.run(gameId, {
      title: 'Abandonner la partie en cours ?',
      message: 'La partie et ses scores seront supprimés.',
      confirmLabel: 'Abandonner',
      cancelLabel: 'Poursuivre la partie',
      variant: 'destructive',
    });
    if (!abandoned) this.abandoning.set(false);
  }

  private send(message: OutboundMessage): void {
    this.waiting.set(true);
    this.post(message);
  }

  private post(message: OutboundMessage): void {
    this.lastCommand = message.type;
    this.hub.send(message);
  }

  private refusalText(code: string): string {
    if (code === 'INVALID_STATE' && this.lastCommand === 'trigger_intermediate_ranking') return RANKING_REFUSAL;
    return REFUSALS.get(code) ?? UNKNOWN_REFUSAL;
  }
}
