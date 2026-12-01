import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';

// Le podium réunit les participants dont le rang a une médaille : des ex æquo en font plus de trois, et « argent » peut manquer (décision #144).
const MEDALS = new Map([
    [1, { medal: 'gold', label: 'Or' }],
    [2, { medal: 'silver', label: 'Argent' }],
    [3, { medal: 'bronze', label: 'Bronze' }],
]);

const seconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

@Component({
    selector: 'app-game-results',
    templateUrl: './game-results.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameResults {
    private readonly gameState = inject(GameStateService);
    protected readonly podium = computed(() =>
        (this.gameState.state().finalRanking ?? []).flatMap(entry => {
            const medal = MEDALS.get(entry.rank);
            return medal === undefined ? [] : [{ ...entry, ...medal, time: `${seconds.format(entry.total_time_ms / 1000)} s` }];
        }));
    protected readonly fullRanking = computed(() =>
        (this.gameState.state().finalRanking ?? []).map(entry => ({ ...entry, time: `${seconds.format(entry.total_time_ms / 1000)} s` })));
}
