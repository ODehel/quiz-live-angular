import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Icon } from '../../shared/ui/icon/icon';
import { injectBuzzersKnown } from './buzzers-known';
import { rankingMetaOf, rankingRowsOf } from './ranking-rows';
import { seatsOf } from './table-seats';

// Le classement permanent de la colonne de droite (`.panel.ranking` de `docs/quiz-buzzer-pilotage.html`, US-ANG-008 CA-83 à CA-85),
// au-dessus du panneau des sons, dans tous les états du pilotage.
@Component({
  selector: 'app-ranking-panel',
  imports: [Icon],
  templateUrl: './ranking-panel.html',
  styleUrl: './ranking-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-flash]': 'flash()' },
})
export class RankingPanel {
  private readonly gameState = inject(GameStateService);
  private readonly buzzersKnown = injectBuzzersKnown();
  // L'état en direct de chaque participant est celui de sa tuile (CA-84, CA-80) : mêmes participants connectés, même liste connue que la table.
  private readonly seats = computed(() => {
    const connected = this.gameState.connectedParticipants().map(({ order }) => order);
    return seatsOf(this.gameState.state(), connected, this.buzzersKnown(), null);
  });
  protected readonly rows = computed(() => rankingRowsOf(this.gameState.state(), this.seats()));
  // À chaque classement diffusé aux buzzers, le panneau clignote (CA-85) : le nom alterne pour relancer l'animation de la feuille.
  protected readonly flash = computed(() => {
    const broadcasts = this.gameState.state().rankingBroadcasts;
    if (broadcasts === 0) return null;
    return broadcasts % 2 === 1 ? 'odd' : 'even';
  });
  protected readonly meta = computed(() => rankingMetaOf(this.gameState.state()));
}
