import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { GameService } from '../../core/games/game.service';
import { QuestionService } from '../../core/questions/question.service';
import { timeOf } from '../../shared/format/seconds';
import { HistoryDetail, historyOf, McqCellSource, SpeedWinnerSource } from './results-history';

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

function mcqCellOf(results: McqCellSource[], name: string): DetailCell {
    const result = results.find(entry => entry.participant_name === name);
    if (result === undefined || result.answer === null) return NO_DATA;
    return { tone: result.correct ? 'success' : 'danger', text: pointsText(result.points_earned) };
}

function speedCellOf(winner: SpeedWinnerSource | null, name: string): DetailCell {
    if (winner === null) return NO_DATA;
    return winner.participant_name === name ? { tone: 'success', text: pointsText(winner.points_earned) } : { tone: 'neutral', text: '0' };
}

const cellOf = (detail: HistoryDetail, name: string): DetailCell =>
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
    private readonly games = inject(GameService);
    private readonly questions = inject(QuestionService);
    // `/games/:id/results` relit la partie du hub (CA-43) ; `/pilot/results`, sans identifiant, lit la partie jouée en direct (CA-42).
    private readonly gameId = inject(ActivatedRoute).snapshot.paramMap.get('id');
    private readonly history = signal<ReturnType<typeof historyOf> | null>(null);
    private readonly failed = signal(false);
    // Une partie interrompue par une erreur : le hub n'en compte que les questions jouées (US-013 CA-17, décision #297).
    protected readonly partial = computed(() => this.history()?.partial === true);
    protected readonly loading = computed(() => this.gameId !== null && this.history() === null && !this.failed());
    protected readonly unavailable = this.failed.asReadonly();

    private readonly ranking = computed(() =>
        this.gameId === null ? (this.gameState.state().finalRanking ?? []) : (this.history()?.ranking ?? []));
    private readonly details = computed((): HistoryDetail[] =>
        this.gameId === null ? this.gameState.state().questionDetails : (this.history()?.details ?? []));

    constructor() {
        if (this.gameId !== null) void this.load(this.gameId);
    }

    private async load(id: string): Promise<void> {
        try {
            const results = await this.games.getResults(id);
            const facts = await Promise.all(results.questions.map(({ questionId }) => firstValueFrom(this.questions.read(questionId))));
            this.history.set(historyOf(results, facts));
        } catch {
            this.failed.set(true);
        }
    }

    protected readonly fullRanking = computed(() =>
        this.ranking().map(entry => ({ ...entry, time: timeOf(entry.total_time_ms) })));
    protected readonly podium = computed(() =>
        this.fullRanking().flatMap(entry => {
            const medal = MEDALS.get(entry.rank);
            return medal === undefined ? [] : [{ ...entry, ...medal }];
        }));

    protected readonly detailRows = computed(() =>
        this.details().map(detail => ({
            number: `Q${detail.questionIndex + 1}`,
            title: detail.title,
            type: detail.type,
            cells: this.fullRanking().map(entry => cellOf(detail, entry.participant_name)),
        })));

    // La question, comptée à partir de 1, où la partie a été reprise par « Voir » (décision #306) ; `null` pour une partie jouée de bout en bout,
    // ou reprise avant la première question : rien n'a été perdu (#306 (b)).
    protected readonly resumedQuestion = computed(() => {
        // Le hub donne toute la partie relue : aucune question perdue, quoi que la mémoire ait gardé d'une reprise.
        const resumedAt = this.gameId === null ? this.gameState.state().resumedAt : null;
        return resumedAt === null || resumedAt === 0 ? null : resumedAt + 1;
    });

    protected readonly canStartNewGame = computed(() => !this.gameState.isPiloting());

    protected onNewGameClick(): void {
        void this.router.navigate(['/games/new']);
    }
}
