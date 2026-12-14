import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { timeOf } from '../../shared/format/seconds';
import { Icon } from '../../shared/ui/icon/icon';

// Le classement que le maître vient de demander, par-dessus l'écran de pilotage : il ne change pas l'état de la partie et ne se ferme que par le maître (US-ANG-008 CA-3, CA-37 à CA-39).
@Component({
  selector: 'app-ranking',
  imports: [Icon],
  templateUrl: './ranking.html',
  styleUrl: './ranking.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
})
export class Ranking {
  private readonly gameState = inject(GameStateService);
  // Le nom du quiz que `Play` a lu ; `null` tant qu'il est inconnu.
  readonly quizName = input<string | null>(null);
  protected readonly entries = computed(() => (this.gameState.state().ranking ?? []).map(entry => ({ ...entry, time: timeOf(entry.total_time_ms) })));

  protected close(): void {
    this.gameState.dismissRanking();
  }
}
