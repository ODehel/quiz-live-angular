import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { timeOf } from '../../shared/format/seconds';
import { Icon } from '../../shared/ui/icon/icon';

// Le hub envoie les propositions dans l'ordre A, B, C, D (`choices` de la question).
const LETTERS = ['A', 'B', 'C', 'D'];

@Component({
  selector: 'app-mcq-control',
  imports: [Icon],
  templateUrl: './mcq-control.html',
  styleUrl: './mcq-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class McqControl {
  protected readonly gameState = inject(GameStateService);
  private readonly webSocket = inject(WebSocketService);
  // Liste des buzzers « inconnue » (CA-13b) : `expectedAnswerCount()` vaudrait `0` à tort. Même règle que le lobby (décision #264) : `isConnected` et non `isDisconnected`, qui ne couvre que les causes permanentes.
  protected readonly expectedAnswers = computed(() => (this.gameState.buzzersKnown() && this.webSocket.isConnected() ? String(this.gameState.expectedAnswerCount()) : '—'));
  // Une carte par proposition : sa lettre, son texte et les votes reçus (CA-57).
  protected readonly cards = computed(() => {
    const { choices, playerAnswers, participants } = this.gameState.state();
    return choices.map((text, index) => {
      // Les votants dans l'ordre d'arrivée de leur réponse.
      const voters = playerAnswers
        .filter(({ answer }) => answer === LETTERS[index])
        .map(({ participant_order, participant_name, time_ms }) => ({ order: participant_order, initial: initialOf(participant_name), name: participant_name, time: timeOf(time_ms) }));
      const count = voters.length;
      // La barre se remplit sur les participants de la partie ; sans participant, elle reste vide.
      const fill = participants.length === 0 ? 0 : (count / participants.length) * 100;
      return { letter: LETTERS[index], text, count, unit: count < 2 ? 'vote' : 'votes', fill, voters };
    });
  });
  readonly waiting = input(false);
  readonly triggerChoices = output();
  readonly triggerCorrection = output();
  readonly triggerNext = output();

  // Avant la correction une proposition n'est ni juste ni fausse : `undefined` n'écrit pas l'attribut.
  protected choiceState(index: number): 'correct' | 'wrong' | undefined {
    if (this.gameState.status() !== 'QUESTION_CLOSED') return undefined;
    return LETTERS[index] === this.gameState.state().lastSummaryMcq?.correct_answer ? 'correct' : 'wrong';
  }
}
