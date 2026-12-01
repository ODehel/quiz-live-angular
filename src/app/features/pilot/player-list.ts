import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';

const NOTHING = '—';

const seconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

@Component({
  selector: 'app-player-list',
  templateUrl: './player-list.html',
  styleUrl: './player-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerList {
  private readonly gameState = inject(GameStateService);
  protected readonly players = computed(() => {
    const { participants, playerAnswers } = this.gameState.state();
    return participants.map(participant => {
      const given = playerAnswers.find(({ participant_order }) => participant_order === participant.order);
      return {
        ...participant,
        answer: given?.answer ?? NOTHING,
        time: given === undefined ? NOTHING : `${seconds.format(given.time_ms / 1000)} s`,
      };
    });
  });
}
