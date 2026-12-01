import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';

const seconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

@Component({
    selector: 'app-game-results',
    templateUrl: './game-results.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameResults {
    private readonly gameState = inject(GameStateService);
    protected readonly podium = computed(() =>
        (this.gameState.state().finalRanking ?? []).map(entry => ({ ...entry, time: `${seconds.format(entry.total_time_ms / 1000)} s` })));
}
