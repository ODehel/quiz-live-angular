import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService, McqResult, PlayerAnswer } from '../../core/game-state/game-state.service';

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

@Component({
  selector: 'app-player-list',
  templateUrl: './player-list.html',
  styleUrl: './player-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerList {
  private readonly gameState = inject(GameStateService);
  protected readonly players = computed(() => {
    const { participants, playerAnswers, lastSummaryMcq } = this.gameState.state();
    const corrected = this.gameState.status() === 'QUESTION_CLOSED';
    return participants.map(participant => ({
      ...participant,
      ...(corrected
        ? afterCorrection(lastSummaryMcq?.results.find(({ participant_order }) => participant_order === participant.order))
        : whileOpen(playerAnswers.find(({ participant_order }) => participant_order === participant.order))),
    }));
  });
}
