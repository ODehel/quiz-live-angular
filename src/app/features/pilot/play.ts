import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, filter, map, of, startWith, switchMap } from 'rxjs';
import { GameStateService, ReadQuestion } from '../../core/game-state/game-state.service';
import { comingQuestionIndex } from '../../core/game-state/question-progress';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { AnnouncedMedia, OutboundMessage, WebSocketService } from '../../core/websocket/websocket.service';
import { Icon } from '../../shared/ui/icon/icon';
import { GameCancellation } from '../../core/games/game-cancellation';
import { QuestionService } from '../../core/questions/question.service';
import { QuizService } from '../../core/quizzes/quiz.service';
import { ThemeService } from '../../core/themes/theme.service';
import { Chrono } from '../../core/question-in-play/chrono';
import { McqControl } from './mcq-control';
import { MediaAnnouncement } from './media-announcement';
import { PilotHeader } from '../../core/question-in-play/pilot-header';
import { PilotTable } from './pilot-table';
import { isQuestionStatus } from '../../core/question-in-play/question-status';
import { RankingPanel } from './ranking-panel';
import { SoundPanel } from './sound-panel';
import { SpeedControl } from './speed-control';

// Les refus qui répondent à un son ou à un média envoyé aux buzzers, jamais à une commande de partie (US-ANG-005 CA-14, CA-19, US-ANG-008 CA-88).
const BROADCAST_REFUSALS = new Map([
  // Un son système : cas théoriquement impossible, géré défensivement (US-ANG-005 CA-14).
  ['UNKNOWN_SYSTEM_SOUND', 'Son système inconnu du serveur'],
  // Le jingle a pu être supprimé entre la lecture du panneau et l'envoi (US-ANG-005 CA-19).
  ['SOUND_NOT_FOUND', 'Jingle introuvable sur le serveur'],
  // Le média a pu être retiré de la question entre sa lecture et l'annonce (US-ANG-008 CA-88).
  ['MEDIA_NOT_FOUND', 'La question n\'a plus ce média'],
]);
const REFUSALS = new Map([
  ['ANSWERS_PENDING', 'Des joueurs n\'ont pas encore répondu'],
  ['INVALID_STATE', 'Cette action n\'est pas possible dans l\'état actuel de la partie'],
  ...BROADCAST_REFUSALS,
]);
const UNKNOWN_REFUSAL = 'Le hub a refusé la commande';
// Le refus du classement porte son propre texte : le maître n'a rien d'autre à comprendre de « l'état actuel » (CA-40).
const RANKING_REFUSAL = 'Classement indisponible dans cet état';

function mediaOf(imagePath: string | null, audioPath: string | null): AnnouncedMedia[] {
  return [...(imagePath === null ? [] : ['image' as const]), ...(audioPath === null ? [] : ['sound' as const])];
}

@Component({
  selector: 'app-play',
  imports: [Chrono, Icon, McqControl, MediaAnnouncement, NgTemplateOutlet, PilotHeader, PilotTable, RankingPanel, SoundPanel, SpeedControl],
  templateUrl: './play.html',
  styleUrl: './play.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-ambient]': 'ambient()', '[attr.data-buzzer]': 'ambientBuzzer()' },
})
export class Play {
  protected readonly gameState = inject(GameStateService);
  protected readonly hub = inject(WebSocketService);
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
  // La question à venir, celle que « Déclencher la question » annoncera : la première, ou celle qui suit la dernière jouée ; seulement en `OPEN`, où le hub accepte
  // l'annonce d'un média (hub US-016 CA-44).
  private readonly comingQuestionId = computed(() => {
    if (this.gameState.status() !== 'OPEN') return null;
    return this.questionIds()?.[comingQuestionIndex(this.gameState.state().questionIndex)] ?? null;
  });
  // Ses médias ; aucun pendant une question, ce qui vide ceux de la précédente avant de lire la suivante. Un échec de lecture n'en propose aucun, la partie reste
  // jouable (CA-86). `MEDIA_NOT_FOUND` dit que la lecture est périmée : la question est relue (CA-88).
  protected readonly comingMedia = toSignal(
    toObservable(this.comingQuestionId).pipe(
      switchMap(id =>
        id === null
          ? of([])
          : this.gameState.hubErrors$.pipe(
              filter(code => code === 'MEDIA_NOT_FOUND'),
              startWith(null),
              switchMap(() =>
                this.questions.read(id).pipe(
                  map(({ imagePath, audioPath }) => mediaOf(imagePath, audioPath)),
                  catchError(() => of([])),
                ),
              ),
            ),
      ),
    ),
    { initialValue: [] },
  );
  // Une partie rechargée en pleine question : le sync du hub n'en dit ni le type, ni le titre, ni les propositions. Sa place dans le quiz la donne, `read` la relit (décision #346).
  // La clé porte l'index et l'id : tant qu'elle ne change pas, rien n'est relu, quoi que l'état fasse d'autre.
  private readonly unknownQuestion = computed(
    () => {
      const { status, questionType, questionIndex } = this.gameState.state();
      const id = isQuestionStatus(status) && questionType === null && questionIndex !== null ? this.questionIds()?.[questionIndex] : undefined;
      return id === undefined || questionIndex === null ? null : { id, questionIndex };
    },
    { equal: (left, right) => left?.id === right?.id && left?.questionIndex === right?.questionIndex },
  );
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
  // Une coupure remet aussi l'attente à faux : la commande partie juste avant ne sera jamais suivie d'un changement de statut (la réponse est perdue).
  protected readonly waiting = linkedSignal({ source: () => [this.gameState.status(), this.hub.isConnected()] as const, computation: () => false });
  // Sans connexion, aucune commande ne part : les boutons sont inertes comme pendant l'attente d'une réponse.
  protected readonly commandsLocked = computed(() => this.waiting() || !this.hub.isConnected());

  protected readonly abandoning = signal(false);
  private readonly backButton = viewChild<ElementRef<HTMLButtonElement>>('backButton');
  // Le hub a mis la partie en `IN_ERROR` : elle ne reprend pas (US-ANG-010 CA-24, CA-26).
  protected readonly inError = computed(() => this.gameState.status() === 'IN_ERROR');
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
    // Un échec de lecture ne montre rien de plus : la question reste jouable, le maître le sait (décision #346).
    toObservable(this.unknownQuestion)
      .pipe(
        switchMap(unknown =>
          unknown === null
            ? EMPTY
            : this.questions.read(unknown.id).pipe(
                map(({ type, title, choices, timeLimit }): ReadQuestion => ({ questionIndex: unknown.questionIndex, type, title, choices: choices ?? [], timeLimit })),
                catchError(() => {
                  this.toast.error('La question n\'a pas pu être relue');
                  return EMPTY;
                }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(question => this.gameState.describeQuestion(question));
    // Le reste de la page devient inerte : le clavier perdrait son focus, la seule issue le reçoit (CA-26).
    effect(() => this.backButton()?.nativeElement.focus());
    // Le hub annonce qu'une partie démarrée est supprimée ailleurs (CA-91) : sauf si c'est l'appel de ce maître de jeu, il le dit et rentre au dashboard.
    this.gameState.abandoned$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.cancellation.deleting()) return;
      this.toast.add({ message: 'La partie a été abandonnée', type: 'info', duration: TOAST_DURATION });
      void this.router.navigate(['/dashboard']);
    });
    this.gameState.hubErrors$.pipe(takeUntilDestroyed()).subscribe(code => {
      // Le refus d'un son ou d'un média répond à lui seul : une commande de partie en attente le reste.
      if (!BROADCAST_REFUSALS.has(code)) this.waiting.set(false);
      // Le bandeau de la partie en erreur dit tout : un toast « le hub a refusé la commande » serait faux (CA-24). Sans partie mise en erreur, le toast reste.
      if (code === 'INTERNAL_ERROR' && this.inError()) return;
      this.toast.error(this.refusalText(code));
    });
  }

  protected backToDashboard(): void {
    void this.router.navigate(['/dashboard']);
  }

  protected triggerTitle(): void {
    this.send({ type: 'trigger_title' });
  }

  // Sans attente : l'annonce ne change pas le statut ; `question_media` la confirme (CA-87).
  protected announceMedia(media: AnnouncedMedia): void {
    this.post({ type: 'trigger_media', media });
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
    if (this.post({ type: 'trigger_next_question' })) this.gameState.beginNextQuestion();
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
    if (this.post(message)) this.waiting.set(true);
  }

  // Faux quand la commande n'est pas partie (socket non ouverte) : rien ne change alors à l'écran.
  private post(message: OutboundMessage): boolean {
    if (!this.hub.send(message)) return false;
    this.lastCommand = message.type;
    return true;
  }

  private refusalText(code: string): string {
    if (code === 'INVALID_STATE' && this.lastCommand === 'trigger_intermediate_ranking') return RANKING_REFUSAL;
    return REFUSALS.get(code) ?? UNKNOWN_REFUSAL;
  }
}
