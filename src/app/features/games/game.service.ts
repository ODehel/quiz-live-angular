import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable, timeout } from 'rxjs';
import { CreatedGame, GameStatus, StartedGame } from '../../core/game-state/game-state.service';

interface Participant {
    order: number;
    name: string;
}

interface CreatedGameResponse {
    id: string;
    quiz_id: string;
    participants: Participant[];
}

const GAMES_PER_PAGE = 20;
const LATEST_GAME_REQUEST_TIMEOUT_MS = 10_000;

interface Game {
    id: string;
    quizId: string;
    status: GameStatus;
    participants: Participant[];
}

interface GameSummary {
    id: string;
    quizId: string;
    status: GameStatus;
    createdAt: string;
    participantCount: number;
}

export interface GameListPage {
    games: GameSummary[];
    page: number;
    total: number;
    totalPages: number;
}

interface GameResponse {
    id: string;
    quiz_id: string;
    status: GameStatus;
    created_at: string;
    participants: Participant[];
}

interface GameListResponse {
    data: GameResponse[];
    page: number;
    total: number;
    total_pages: number;
}

function toGame({ id, quiz_id, status, participants }: GameResponse): Game {
    return { id, quizId: quiz_id, status, participants };
}

@Injectable({ providedIn: 'root' })
export class GameService {
    private readonly http = inject(HttpClient);

    getAll(page: number, limit = GAMES_PER_PAGE): Observable<GameListPage> {
        return this.http
            .get<GameListResponse>('/api/v1/games', { params: { page, limit } })
            .pipe(map(response => ({
                games: response.data.map(({ id, quiz_id, status, created_at, participants }) => ({
                    id,
                    quizId: quiz_id,
                    status,
                    createdAt: created_at,
                    participantCount: participants.length
                })),
                page: response.page,
                total: response.total,
                totalPages: response.total_pages
            })));
    }

    getById(id: string): Promise<Game> {
        return firstValueFrom(
            this.http
                .get<GameResponse>(`/api/v1/games/${id}`)
                .pipe(map(toGame)),
        );
    }

    getLatest(): Promise<Game | null> {
        return firstValueFrom(
            this.http
                .get<GameListResponse>('/api/v1/games', { params: { page: 1, limit: 1 } })
                .pipe(timeout(LATEST_GAME_REQUEST_TIMEOUT_MS), map(({ data }) => {
                    const game = data.at(0);
                    return game === undefined ? null : toGame(game);
                })),
        );
    }

    create(quizId: string, participants: string[]): Promise<CreatedGame> {
        return firstValueFrom(
            this.http
                .post<CreatedGameResponse>('/api/v1/games', { quiz_id: quizId, participants })
                .pipe(map(({ id, quiz_id, participants }) => ({ id, quizId: quiz_id, participants }))),
        );
    }

    start(id: string): Promise<StartedGame> {
        return firstValueFrom(this.http.post<StartedGame>(`/api/v1/games/${id}/start`, {}));
    }

    delete(id: string): Promise<void> {
        return firstValueFrom(this.http.delete<void>(`/api/v1/games/${id}`).pipe(map(() => undefined)));
    }
}
