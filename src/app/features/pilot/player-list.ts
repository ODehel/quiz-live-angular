import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Buzzer, GameStateService, GameStatus, McqResult, PlayerAnswer } from '../../core/game-state/game-state.service';

const NOTHING = '—';

const seconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const timeOf = (ms: number) => `${seconds.format(ms / 1000)} s`;

interface Detail {
  answer: string;
  time: string;
  points: string;
}

const nothingYet: Detail = { answer: NOTHING, time: NOTHING, points: NOTHING };

const whileOpen = (given: PlayerAnswer | undefined): Detail =>
  given === undefined ? nothingYet : { ...nothingYet, answer: given.answer, time: timeOf(given.time_ms) };

// Sans réponse, le hub donne `time_ms` = la durée de la question entière : ce n'est pas un temps de réponse.
const afterCorrection = (result: McqResult | undefined): Detail =>
  result === undefined
    ? nothingYet
    : {
        answer: result.answer ?? NOTHING,
        time: result.answer === null ? NOTHING : timeOf(result.time_ms),
        points: `+${result.points_earned}`,
      };

// Les réponses ne se montrent que pendant la question et sa correction : entre deux questions, ce sont celles de la précédente.
const detailOf = (status: GameStatus | null, order: number, answers: PlayerAnswer[], results: McqResult[]): Detail => {
  if (status === 'QUESTION_OPEN') return whileOpen(answers.find(({ participant_order }) => participant_order === order));
  if (status === 'QUESTION_CLOSED') return afterCorrection(results.find(({ participant_order }) => participant_order === order));
  return nothingYet;
};

// Sur une SPEED, un joueur est prêt à buzzer, a buzzé (le buzzer tient la question) ou est bloqué : invalidé, ou arrêté par le buzz d'un autre (CA-27, CA-30).
const speedStatusOf = (status: GameStatus | null, order: number, buzzer: Buzzer | null, invalidated: number[]): string | null => {
  if (status === 'QUESTION_BUZZED') return buzzer?.order === order ? 'Buzzé' : 'Bloqué';
  if (status === 'QUESTION_OPEN') return invalidated.includes(order) ? 'Bloqué' : 'Prêt';
  return null;
};

@Component({
  selector: 'app-player-list',
  templateUrl: './player-list.html',
  styleUrl: './player-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerList {
  private readonly gameState = inject(GameStateService);
  protected readonly players = computed(() => {
    const { participants, playerAnswers, lastSummaryMcq, questionType, currentBuzzer, invalidatedOrders } = this.gameState.state();
    const status = this.gameState.status();
    const connected = this.gameState.connectedParticipants();
    return participants.map(participant => ({
      ...participant,
      ...detailOf(status, participant.order, playerAnswers, lastSummaryMcq?.results ?? []),
      // Un joueur dont le buzzer n'est pas connecté ne peut pas buzzer : ni prêt, ni bloqué.
      status: questionType !== 'SPEED' ? null : connected.includes(participant) ? speedStatusOf(status, participant.order, currentBuzzer, invalidatedOrders) : NOTHING,
    }));
  });
}
