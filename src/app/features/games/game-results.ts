import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { GameStateService } from '../../core/game-state/game-state.service';
import { timeOf } from '../../shared/format/seconds';

// Le podium réunit les participants dont le rang a une médaille : des ex æquo en font plus de trois, et « argent » peut manquer (décision #144).
const MEDALS = new Map([
    [1, { medal: 'gold', label: 'Or' }],
    [2, { medal: 'silver', label: 'Argent' }],
    [3, { medal: 'bronze', label: 'Bronze' }],
]);

@Component({
    selector: 'app-game-results',
    templateUrl: './game-results.html',
    styleUrl: './game-results.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameResults {
    private readonly gameState = inject(GameStateService);
    private readonly router = inject(Router);
    protected readonly fullRanking = computed(() =>
        (this.gameState.state().finalRanking ?? []).map(entry => ({ ...entry, time: timeOf(entry.total_time_ms) })));
    protected readonly podium = computed(() =>
        this.fullRanking().flatMap(entry => {
            const medal = MEDALS.get(entry.rank);
            return medal === undefined ? [] : [{ ...entry, ...medal }];
        }));

    protected readonly detailRows = computed(() =>
        this.gameState.state().questionDetails.map(detail => ({
            number: `Q${detail.questionIndex + 1}`,
            title: detail.title,
            type: detail.type,
        })));

    protected readonly canStartNewGame = computed(() => !this.gameState.isPiloting());

    protected onNewGameClick(): void {
        void this.router.navigate(['/games/new']);
    }
}
