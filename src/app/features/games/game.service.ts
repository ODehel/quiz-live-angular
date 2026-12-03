import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';
import { CreatedGame, GameStatus, StartedGame } from '../../core/game-state/game-state.service';

interface CreatedGameResponse {
    id: string;
    quiz_id: string;
    participants: { order: number; name: string }[];
}

const GAMES_PER_PAGE = 20;

interface Game {
    id: string;
    quizId: string;
    status: GameStatus;
    participants: { order: number; name: string }[];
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
    participants: { order: number; name: string }[];
}

interface GameListResponse {
    data: GameResponse[];
    page: number;
    total: number;
    total_pages: number;
}

@Injectable({ providedIn: 'root' })
export class GameService {
    private readonly http = inject(HttpClient);

    getAll(page: number): Observable<GameListPage> {
        return this.http
            .get<GameListResponse>('/api/v1/games', { params: { page, limit: GAMES_PER_PAGE } })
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
                .pipe(map(({ id, quiz_id, status, participants }) => ({ id, quizId: quiz_id, status, participants }))),
        );
    }

    getLatest(): Promise<Game | null> {
        return firstValueFrom(
            this.http
                .get<GameListResponse>('/api/v1/games', { params: { page: 1, limit: 1 } })
                .pipe(map(({ data }) => {
                    const game = data.at(0);
                    return game === undefined
                        ? null
                        : { id: game.id, quizId: game.quiz_id, status: game.status, participants: game.participants };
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
