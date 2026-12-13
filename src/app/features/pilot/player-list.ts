import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameState, GameStateService, GameStatus, McqResult, PlayerAnswer } from '../../core/game-state/game-state.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { timeOf } from '../../shared/format/seconds';

const NOTHING = '—';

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

// Sur une SPEED, un joueur est prêt à buzzer ou bloqué : invalidé, ou arrêté par le buzz d'un autre (CA-27, CA-30) ; le buzzeur n'est pas dans le bandeau (CA-65).
const speedStatusOf = (status: GameStatus | null, order: number, invalidated: number[]): string | null => {
  if (status === 'QUESTION_BUZZED') return 'Bloqué';
  if (status === 'QUESTION_OPEN') return invalidated.includes(order) ? 'Bloqué' : 'Prêt';
  return null;
};

// Le libellé n'existe que pendant une SPEED jouée (CA-64) ; un joueur dont le buzzer n'est pas assigné et connecté ne peut pas buzzer : ni prêt, ni bloqué (#167).
const statusOf = (questionType: GameState['questionType'], connected: boolean, speedStatus: () => string | null): string | null => {
  switch (questionType) {
    case 'SPEED': {
      const speed = speedStatus();
      return speed !== null && !connected ? NOTHING : speed;
    }
    case 'MCQ':
    case null:
      return null;
  }
};

// Le bandeau selon l'état (CA-65) : grandes cartes « prêtes » tant qu'on peut buzzer, cartes compactes atténuées au buzz, compactes sinon.
interface Header {
  variant: 'ready' | 'locked' | 'compact';
  title: string;
  counter: { count: string; unit: string } | null;
}

// N / M : M joueurs connectés (hors buzzeur au buzz), N d'entre eux non invalidés sur la question.
const countOf = (connected: number[], invalidated: number[]): string =>
  `${connected.filter(order => !invalidated.includes(order)).length} / ${connected.length}`;

@Component({
  selector: 'app-player-list',
  templateUrl: './player-list.html',
  styleUrl: './player-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-variant]': 'header().variant' },
})
export class PlayerList {
  private readonly gameState = inject(GameStateService);
  protected readonly header = computed((): Header => {
    const { questionType, currentBuzzer, invalidatedOrders } = this.gameState.state();
    const status = this.gameState.status();
    const connected = this.gameState.connectedParticipants().map(({ order }) => order);
    if (questionType === 'SPEED' && status === 'QUESTION_OPEN') {
      return { variant: 'ready', title: 'Joueurs prêts à buzzer', counter: { count: countOf(connected, invalidatedOrders), unit: 'armés' } };
    }
    if (questionType === 'SPEED' && status === 'QUESTION_BUZZED') {
      const waiting = connected.filter(order => order !== currentBuzzer?.order);
      return { variant: 'locked', title: 'Joueurs verrouillés', counter: { count: countOf(waiting, invalidatedOrders), unit: 'dans l\'attente' } };
    }
    return { variant: 'compact', title: 'Joueurs', counter: null };
  });
  protected readonly players = computed(() => {
    const { participants, playerAnswers, lastSummaryMcq, questionType, currentBuzzer, invalidatedOrders } = this.gameState.state();
    const status = this.gameState.status();
    const connected = this.gameState.connectedParticipants();
    // Le buzzeur tient la question : le spotlight le montre, le bandeau ne garde que les autres (CA-65).
    // L'état garde le buzzeur une fois la question close : seul `QUESTION_BUZZED` l'écarte.
    const holder = status === 'QUESTION_BUZZED' ? currentBuzzer?.order : undefined;
    return participants.filter(({ order }) => order !== holder).map(participant => ({
      ...participant,
      initial: initialOf(participant.name),
      // Le rang du dernier classement reçu : aucun avant la première correction (CA-64).
      rank: participant.rank === undefined ? null : `#${participant.rank}`,
      ...detailOf(status, participant.order, playerAnswers, lastSummaryMcq?.results ?? []),
      status: statusOf(questionType, connected.includes(participant), () => speedStatusOf(status, participant.order, invalidatedOrders)),
    }));
  });
}
