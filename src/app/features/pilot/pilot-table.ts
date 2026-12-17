import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Icon } from '../../shared/ui/icon/icon';
import { TableSeat } from './table-seat';
import { seatsOf } from './table-seats';

// La table vue de dessus (`.panel` et `.plan` de `docs/quiz-buzzer-pilotage.html`, CA-77 à CA-80) : un participant par tuile, lecture seule.
@Component({
  selector: 'app-pilot-table',
  imports: [Icon, TableSeat],
  templateUrl: './pilot-table.html',
  styleUrl: './pilot-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PilotTable {
  private readonly gameState = inject(GameStateService);
  protected readonly seats = computed(() =>
    seatsOf(this.gameState.state(), this.gameState.connectedParticipants().map(({ order }) => order)),
  );
}
