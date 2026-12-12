import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { GameStateService, QuestionDetail } from '../../core/game-state/game-state.service';
import { timeOf } from '../../shared/format/seconds';

// Le podium réunit les participants dont le rang a une médaille : des ex æquo en font plus de trois, et « argent » peut manquer (décision #144).
const MEDALS = new Map([
    [1, { medal: 'gold', label: 'Or' }],
    [2, { medal: 'silver', label: 'Argent' }],
    [3, { medal: 'bronze', label: 'Bronze' }],
]);

interface DetailCell {
    tone: 'success' | 'danger' | 'neutral';
    text: string;
}

const pointsText = (points: number): string => points > 0 ? `+${points}` : '0';

function cellOf(detail: QuestionDetail, name: string): DetailCell {
    if (detail.type === 'SPEED' && detail.winner === null) return { tone: 'neutral', text: '–' };
    if (detail.type === 'SPEED') return detail.winner?.participant_name === name ? { tone: 'success', text: pointsText(detail.winner.points_earned) } : { tone: 'neutral', text: '0' };
    const result = detail.results.find(entry => entry.participant_name === name);
    if (result === undefined || result.answer === null) return { tone: 'neutral', text: '–' };
    return { tone: result.correct ? 'success' : 'danger', text: pointsText(result.points_earned) };
}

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
            cells: this.fullRanking().map(entry => cellOf(detail, entry.participant_name)),
        })));

    protected readonly canStartNewGame = computed(() => !this.gameState.isPiloting());

    protected onNewGameClick(): void {
        void this.router.navigate(['/games/new']);
    }
}
