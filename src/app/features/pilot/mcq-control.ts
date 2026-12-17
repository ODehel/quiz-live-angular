import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GameStateService, McqSummary } from '../../core/game-state/game-state.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { unitOf } from '../../shared/format/plural';
import { Icon } from '../../shared/ui/icon/icon';
import { injectBuzzersKnown } from './buzzers-known';
import { ChoiceCard, McqChoice } from './mcq-choice';
import { PilotFooter } from '../../shared/ui/pilot-footer/pilot-footer';

// Le hub envoie les propositions dans l'ordre A, B, C, D (`choices` de la question).
const LETTERS = ['A', 'B', 'C', 'D'];

// Un joueur attendu comme la scène le montre : son initiale et son nom (CA-59).
const playerOf = (order: number, name: string) => ({ order, initial: initialOf(name), name });

// Avant la correction (pas de résumé) une proposition n'est ni juste ni fausse : `undefined` n'écrit pas l'attribut (CA-18).
function stateOf(letter: string, summary: McqSummary | null): ChoiceCard['state'] {
  if (summary === null) return undefined;
  return letter === summary.correct_answer ? 'correct' : 'wrong';
}

@Component({
  selector: 'app-mcq-control',
  imports: [Icon, McqChoice, PilotFooter],
  templateUrl: './mcq-control.html',
  styleUrl: './mcq-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class McqControl {
  protected readonly gameState = inject(GameStateService);
  private readonly buzzersKnown = injectBuzzersKnown();
  // Les joueurs attendus (CA-13), `null` quand la liste des buzzers est « inconnue » (CA-13b) : `connectedParticipants()` serait vide à tort.
  private readonly expectedPlayers = computed(() => (this.buzzersKnown() ? this.gameState.connectedParticipants() : null));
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
  // Les votes : pendant le vote, les réponses reçues ; corrigée (le résumé n'existe qu'une fois la question corrigée), les résultats (CA-74, sources du CA-57).
  // Un joueur sans réponse (`answer` à `null`) ne tombe sur aucune lettre.
  private readonly votes = computed(() => {
    const { playerAnswers, lastSummaryMcq } = this.gameState.state();
    return (lastSummaryMcq?.results ?? playerAnswers).map(({ answer }) => answer);
  });
  // Une carte compacte par proposition : sa lettre, son texte et son nombre de votes (CA-74) ; qui a voté quoi est sur la table (CA-78).
  protected readonly cards = computed((): ChoiceCard[] => {
    const { choices, participants, lastSummaryMcq } = this.gameState.state();
    const votes = this.votes();
    return choices.map((text, index) => {
      const letter = LETTERS[index];
      const count = votes.filter(answer => answer === letter).length;
      // La barre se remplit sur les participants de la partie ; sans participant, elle reste vide.
      const fill = participants.length === 0 ? 0 : (count / participants.length) * 100;
      return { letter, text, count, unit: unitOf(count, 'vote'), fill, state: stateOf(letter, lastSummaryMcq) };
    });
  });
  // Les statistiques de la correction (CA-75, valeurs du CA-60) : la bonne réponse, les justes sur les résultats, les points distribués,
  // le taux de réussite et les joueurs sans vote ; rien avant la correction.
  protected readonly correction = computed(() => {
    const { lastSummaryMcq, choices } = this.gameState.state();
    if (lastSummaryMcq === null) return null;
    const { correct_answer, results } = lastSummaryMcq;
    const right = results.filter(({ correct }) => correct).length;
    return {
      answer: correct_answer === null ? null : { text: choices[LETTERS.indexOf(correct_answer)], letter: correct_answer },
      right,
      total: results.length,
      points: results.reduce((sum, { points_earned }) => sum + points_earned, 0),
      rate: results.length === 0 ? '—' : `${Math.round((right / results.length) * 100)} %`,
      winners: unitOf(right, 'gagnant'),
      silent: results.filter(({ answer }) => answer === null).length,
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
