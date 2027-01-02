import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { GameStatus, isActiveStatus, isInProgressStatus } from '../../core/game-state/game-state.service';
import { StatusBadge } from '../../core/game-state/status-badge';
import { GameListPage, GameService } from '../../core/games/game.service';
import { GameView, isViewable } from '../../core/games/game-view';
import { Icon } from '../../shared/ui/icon/icon';

const LATEST_GAMES_COUNT = 4;

export interface LatestGame {
    id: string;
    quizName: string;
    status: GameStatus;
    createdAt: string;
    participantCount: number;
}

// Les parties jouées (US-ANG-002 CA-3) : finies, erreurs comprises. Le total du hub compte tous les statuts, mais une seule partie peut être en cours
// à la fois (hub US-010 CA-7) ; c'est donc la dernière créée, la première de la première page.
function playedGamesOf({ games, total }: GameListPage): number {
    return games.length > 0 && isInProgressStatus(games[0].status) ? total - 1 : total;
}

@Component({
    selector: 'app-latest-games',
    templateUrl: './latest-games.html',
    styleUrl: './latest-games.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Icon, RouterLink, StatusBadge]
})
export class LatestGames {
    private readonly games = inject(GameService);
    private readonly view = inject(GameView);
    protected readonly isViewable = isViewable;
    protected readonly isActiveStatus = isActiveStatus;
    protected readonly loading = signal(true);
    // `null` = les parties n'ont pas pu être lues : le gabarit affiche `—`.
    protected readonly rows = signal<LatestGame[] | null>([]);
    // La partie la plus récente, ou `null` tant que les parties ne sont pas lues, en échec ou sans partie : le dashboard en tire sa bannière d'erreur (CA-41).
    readonly latest = output<LatestGame | null>();

    // Le nombre de parties jouées, ou `null` si les parties n'ont pas pu être lues : la même réponse le donne, sans appel de plus.
    readonly playedGames = output<number | null>();

    constructor() {
        // L'appel gère son erreur seul (CA-5) : sans les parties on affiche un `—`.
        this.games.getAll(1, LATEST_GAMES_COUNT)
            .pipe(catchError(() => of(null)), takeUntilDestroyed())
            .subscribe(page => {
                const rows = page?.games ?? null;
                this.rows.set(rows);
                this.loading.set(false);
                this.latest.emit(rows?.[0] ?? null);
                this.playedGames.emit(page === null ? null : playedGamesOf(page));
            });
    }

    // « Voir » (CA-16) : même règle que la liste des parties (US-ANG-006 CA-5), écrite une fois.
    protected onViewClick(id: string, status: GameStatus): void {
        void this.view.open(id, status);
    }
}
