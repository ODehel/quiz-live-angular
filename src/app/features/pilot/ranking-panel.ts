import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Icon } from '../../shared/ui/icon/icon';
import { rankingMetaOf, rankingRowsOf } from './ranking-rows';

// Le classement permanent de la colonne de droite (`.panel.ranking` de `docs/quiz-buzzer-pilotage.html`, US-ANG-008 CA-83 à CA-85),
// au-dessus du panneau des sons, dans tous les états du pilotage.
@Component({
  selector: 'app-ranking-panel',
  imports: [Icon],
  templateUrl: './ranking-panel.html',
  styleUrl: './ranking-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingPanel {
  private readonly gameState = inject(GameStateService);
  protected readonly rows = computed(() => rankingRowsOf(this.gameState.state()));
  protected readonly meta = computed(() => rankingMetaOf(this.gameState.state()));
}
