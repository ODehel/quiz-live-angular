import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { GameStateService, McqResult, QuestionDetail, SpeedSummary } from '../../core/game-state/game-state.service';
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

const NO_DATA: DetailCell = { tone: 'neutral', text: '–' };

const pointsText = (points: number): string => points > 0 ? `+${points}` : '0';

function mcqCellOf(results: McqResult[], name: string): DetailCell {
    const result = results.find(entry => entry.participant_name === name);
    if (result === undefined || result.answer === null) return NO_DATA;
    return { tone: result.correct ? 'success' : 'danger', text: pointsText(result.points_earned) };
}

function speedCellOf(winner: SpeedSummary['winner'], name: string): DetailCell {
    if (winner === null) return NO_DATA;
    return winner.participant_name === name ? { tone: 'success', text: pointsText(winner.points_earned) } : { tone: 'neutral', text: '0' };
}

const cellOf = (detail: QuestionDetail, name: string): DetailCell =>
    detail.type === 'MCQ' ? mcqCellOf(detail.results, name) : speedCellOf(detail.winner, name);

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

    // La question, comptée à partir de 1, où la partie a été reprise par « Voir » (décision #306) ; `null` pour une partie jouée de bout en bout,
    // ou reprise avant la première question : rien n'a été perdu (#306 (b)).
    protected readonly resumedQuestion = computed(() => {
        const resumedAt = this.gameState.state().resumedAt;
        return resumedAt === null || resumedAt === 0 ? null : resumedAt + 1;
    });

    protected readonly canStartNewGame = computed(() => !this.gameState.isPiloting());

    protected onNewGameClick(): void {
        void this.router.navigate(['/games/new']);
    }
}
