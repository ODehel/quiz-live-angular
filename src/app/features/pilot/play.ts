import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { ToastService } from '../../core/toast/toast.service';
import { OutboundMessage, WebSocketService } from '../../core/websocket/websocket.service';
import { GameCancellation } from '../games/game-cancellation';
import { QuizService } from '../quizzes/quiz.service';
import { McqControl } from './mcq-control';
import { PlayerList } from './player-list';
import { SpeedControl } from './speed-control';

const TOAST_DURATION = 4000;

const REFUSALS = new Map([
  ['ANSWERS_PENDING', 'Des joueurs n\'ont pas encore répondu'],
  ['INVALID_STATE', 'Cette action n\'est pas possible dans l\'état actuel de la partie'],
]);
const UNKNOWN_REFUSAL = 'Le hub a refusé la commande';

@Component({
  selector: 'app-play',
  imports: [McqControl, PlayerList, SpeedControl],
  templateUrl: './play.html',
  styleUrl: './play.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Play {
  protected readonly gameState = inject(GameStateService);
  private readonly hub = inject(WebSocketService);
  private readonly toast = inject(ToastService);
  private readonly quizzes = inject(QuizService);
  private readonly cancellation = inject(GameCancellation);
  // `quizId` est posé par `initFromGame` : `activeGameGuard` n'ouvre la route qu'en partie.
  // Le total est le nombre de questions du quiz (#92), lu une fois à l'entrée en jeu.
  private readonly total = toSignal(
    this.quizzes.getById(this.gameState.state().quizId!).pipe(
      map(({ question_ids }) => question_ids.length),
      catchError(() => of(null)),
    ),
    { initialValue: null },
  );
  // `question_index` part de 0 côté hub (#145, point 8) : le maître compte à partir de 1.
  // Tant que le total est inconnu (chargement ou échec), `—` seul : l'index n'est jamais montré sans le total (#96).
  // `questionIndex` arrive avec `question_title` : le bloc n'est affiché qu'une fois le titre reçu.
  protected readonly progress = computed(() => {
    const total = this.total();
    return total === null ? '—' : `Question ${this.gameState.state().questionIndex! + 1} / ${total}`;
  });
  // Un clic attend la réponse du hub, qui change toujours le statut ; le statut qui change remet l'attente à faux (CA-10).
  protected readonly waiting = linkedSignal({ source: this.gameState.status, computation: () => false });

  protected readonly abandoning = signal(false);

  constructor() {
    this.gameState.hubErrors$.pipe(takeUntilDestroyed()).subscribe(code => {
      this.waiting.set(false);
      this.toast.add({ message: REFUSALS.get(code) ?? UNKNOWN_REFUSAL, type: 'error', duration: TOAST_DURATION });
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
    this.hub.send({ type: 'trigger_next_question' });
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
    this.hub.send(message);
  }
}
