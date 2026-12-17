import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Icon } from '../../shared/ui/icon/icon';
import { injectBuzzersKnown } from './buzzers-known';
import { TableSeat } from './table-seat';
import { tableMetaOf } from './table-meta';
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
  private readonly buzzersKnown = injectBuzzersKnown();
  private readonly connected = computed(() => this.gameState.connectedParticipants().map(({ order }) => order));
  // Les points de la question en cours, lus du hub par `Play` (CA-53) : le gain potentiel du buzzeur (CA-79), absent tant qu'ils sont inconnus.
  readonly points = input<number | null>(null);
  protected readonly seats = computed(() => seatsOf(this.gameState.state(), this.connected(), this.points()));
  protected readonly meta = computed(() => tableMetaOf(this.gameState.state(), this.connected(), this.buzzersKnown()));
}
