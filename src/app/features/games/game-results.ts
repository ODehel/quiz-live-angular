import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';

// Le podium réunit les participants de rang 3 ou mieux : des ex æquo en font plus de trois (décision #144).
const LAST_PODIUM_RANK = 3;

const seconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

@Component({
    selector: 'app-game-results',
    templateUrl: './game-results.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameResults {
    private readonly gameState = inject(GameStateService);
    protected readonly podium = computed(() =>
        (this.gameState.state().finalRanking ?? []).filter(({ rank }) => rank <= LAST_PODIUM_RANK).map(entry => ({ ...entry, time: `${seconds.format(entry.total_time_ms / 1000)} s` })));
}
