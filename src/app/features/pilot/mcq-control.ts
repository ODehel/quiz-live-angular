import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GameStateService, McqResult, PlayerAnswer } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { timeOf } from '../../shared/format/seconds';
import { Icon } from '../../shared/ui/icon/icon';

// Le hub envoie les propositions dans l'ordre A, B, C, D (`choices` de la question).
const LETTERS = ['A', 'B', 'C', 'D'];

type Vote = PlayerAnswer | McqResult;

// Une réponse reçue pendant le vote n'est ni gagnante ni perdante ; corrigée, `correct` désigne le gagnant et ses points (CA-58).
function outcomeOf(vote: Vote): { kind: 'winner'; points: string } | { kind: 'loser' } | null {
  if (!('correct' in vote)) return null;
  return vote.correct ? { kind: 'winner', points: `+${vote.points_earned}` } : { kind: 'loser' };
}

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
  // Les votes : pendant le vote, les réponses reçues dans leur ordre d'arrivée ; corrigée (le résumé n'existe qu'une fois la question corrigée),
  // les résultats, du plus rapide au plus lent (CA-57).
  private readonly votes = computed(() => {
    const { playerAnswers, lastSummaryMcq } = this.gameState.state();
    if (lastSummaryMcq === null) return playerAnswers;
    // Un joueur sans réponse (`answer` à `null`) ne tombe sur aucune lettre.
    return [...lastSummaryMcq.results].sort((first, second) => first.time_ms - second.time_ms);
  });
  // Une carte par proposition : sa lettre, son texte et les votes reçus (CA-57).
  protected readonly cards = computed(() => {
    const { choices, participants } = this.gameState.state();
    const votes = this.votes();
    return choices.map((text, index) => {
      const voters = votes
        .filter(({ answer }) => answer === LETTERS[index])
        .map(vote => ({ order: vote.participant_order, initial: initialOf(vote.participant_name), name: vote.participant_name, time: timeOf(vote.time_ms), outcome: outcomeOf(vote) }));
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
