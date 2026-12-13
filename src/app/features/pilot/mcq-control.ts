import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GameStateService, McqResult, McqSummary, PlayerAnswer } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { timeOf } from '../../shared/format/seconds';
import { Icon } from '../../shared/ui/icon/icon';
import { ChoiceCard, McqChoice } from './mcq-choice';
import { CorrectionStats, McqCorrectionStats } from './mcq-correction-stats';
import { McqNonVoters } from './mcq-non-voters';
import { PillPlayer, PlayerBadge } from './mcq-player-pill';
import { PilotFooter } from './pilot-footer';

// Le hub envoie les propositions dans l'ordre A, B, C, D (`choices` de la question).
const LETTERS = ['A', 'B', 'C', 'D'];

type Vote = PlayerAnswer | McqResult;

// Un joueur comme la scène le montre : son initiale et son nom (pastilles des votants, des joueurs attendus et des non-votants).
const playerOf = (order: number, name: string): PlayerBadge => ({ order, initial: initialOf(name), name });

// « vote » ou « votes », « a » ou « ont »… : le singulier jusqu'à 1 (CA-57, CA-60).
const byCount = (count: number, one: string, many: string): string => (count < 2 ? one : many);
const unitOf = (count: number, noun: string): string => byCount(count, noun, `${noun}s`);

// Une réponse reçue pendant le vote n'est ni gagnante ni perdante ; corrigée, `correct` désigne le gagnant et ses points (CA-58).
function outcomeOf(vote: Vote): PillPlayer['outcome'] {
  if (!('correct' in vote)) return null;
  return vote.correct ? { kind: 'winner', points: `+${vote.points_earned}` } : { kind: 'loser' };
}

// Avant la correction (pas de résumé) une proposition n'est ni juste ni fausse : `undefined` n'écrit pas l'attribut (CA-18).
function stateOf(letter: string, summary: McqSummary | null): ChoiceCard['state'] {
  if (summary === null) return undefined;
  return letter === summary.correct_answer ? 'correct' : 'wrong';
}

@Component({
  selector: 'app-mcq-control',
  imports: [Icon, McqChoice, McqCorrectionStats, McqNonVoters, PilotFooter],
  templateUrl: './mcq-control.html',
  styleUrl: './mcq-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class McqControl {
  protected readonly gameState = inject(GameStateService);
  private readonly webSocket = inject(WebSocketService);
  // Les joueurs attendus (CA-13), `null` quand la liste des buzzers est « inconnue » (CA-13b) : `connectedParticipants()` serait vide à tort.
  // Même règle que le lobby (décision #264) : `isConnected` et non `isDisconnected`, qui ne couvre que les causes permanentes.
  private readonly expectedPlayers = computed(() => (this.gameState.buzzersKnown() && this.webSocket.isConnected() ? this.gameState.connectedParticipants() : null));
  // La progression du vote (CA-59) : « N / M ont voté », la barre à N / M (vide sans M), et les joueurs attendus qui n'ont pas encore répondu.
  protected readonly progress = computed(() => {
    const expected = this.expectedPlayers();
    const answered = this.gameState.state().playerAnswers.map(({ participant_order }) => participant_order);
    return {
      answered: answered.length,
      expected: expected === null ? '—' : String(expected.length),
      fill: expected === null || expected.length === 0 ? 0 : (answered.length / expected.length) * 100,
      pending: (expected ?? []).filter(({ order }) => !answered.includes(order)).map(({ order, name }) => playerOf(order, name)),
    };
  });
  // Les votes : pendant le vote, les réponses reçues dans leur ordre d'arrivée ; corrigée (le résumé n'existe qu'une fois la question corrigée),
  // les résultats, du plus rapide au plus lent (CA-57).
  private readonly votes = computed(() => {
    const { playerAnswers, lastSummaryMcq } = this.gameState.state();
    if (lastSummaryMcq === null) return playerAnswers;
    // Un joueur sans réponse (`answer` à `null`) ne tombe sur aucune lettre.
    return [...lastSummaryMcq.results].sort((first, second) => first.time_ms - second.time_ms);
  });
  // Une carte par proposition : sa lettre, son texte et les votes reçus (CA-57).
  protected readonly cards = computed((): ChoiceCard[] => {
    const { choices, participants, lastSummaryMcq } = this.gameState.state();
    const votes = this.votes();
    return choices.map((text, index) => {
      const letter = LETTERS[index];
      const voters = votes
        .filter(({ answer }) => answer === letter)
        .map(vote => ({ ...playerOf(vote.participant_order, vote.participant_name), time: timeOf(vote.time_ms), outcome: outcomeOf(vote) }));
      const count = voters.length;
      // La barre se remplit sur les participants de la partie ; sans participant, elle reste vide.
      const fill = participants.length === 0 ? 0 : (count / participants.length) * 100;
      return { letter, text, count, unit: unitOf(count, 'vote'), fill, voters, state: stateOf(letter, lastSummaryMcq) };
    });
  });
  // Les statistiques de la correction (CA-60) : la bonne réponse, les points distribués, le taux de réussite ; rien avant la correction.
  protected readonly correction = computed((): (CorrectionStats & { winners: string; nonVoters: PillPlayer[]; nonVotersUnit: string; nonVotersVerb: string }) | null => {
    const { lastSummaryMcq, choices } = this.gameState.state();
    if (lastSummaryMcq === null) return null;
    const { correct_answer, results } = lastSummaryMcq;
    const right = results.filter(({ correct }) => correct).length;
    const nonVoters = results
      .filter(({ answer }) => answer === null)
      .map(({ participant_order, participant_name }): PillPlayer => ({ ...playerOf(participant_order, participant_name), time: null, outcome: { kind: 'absent' } }));
    return {
      answer: correct_answer === null ? null : { text: choices[LETTERS.indexOf(correct_answer)], letter: correct_answer },
      right,
      rightUnit: unitOf(right, 'joueur'),
      rightVerb: byCount(right, 'a', 'ont'),
      total: results.length,
      points: results.reduce((sum, { points_earned }) => sum + points_earned, 0),
      rate: results.length === 0 ? '—' : `${Math.round((right / results.length) * 100)} %`,
      winners: unitOf(right, 'gagnant'),
      voted: results.filter(({ answer }) => answer !== null).length,
      nonVoters,
      nonVotersUnit: unitOf(nonVoters.length, 'joueur'),
      nonVotersVerb: byCount(nonVoters.length, 'n\'a', 'n\'ont'),
    };
  });
  readonly waiting = input(false);
  // Les points de la question, lus du hub par `Play` (CA-53) : `null` tant qu'ils sont inconnus, le détail des points distribués est alors absent (CA-60).
  readonly points = input<number | null>(null);
  // Le numéro de la question suivante, donné par `Play` : `null` à la dernière question ou quand le total du quiz est inconnu (CA-61).
  readonly next = input<number | null>(null);
  readonly triggerChoices = output();
  readonly triggerCorrection = output();
  readonly triggerNext = output();
}
