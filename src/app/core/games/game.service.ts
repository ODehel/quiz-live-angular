import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable, timeout } from 'rxjs';
import { CreatedGame, GameStatus, StartedGame } from '../game-state/game-state.service';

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
    quizName: string;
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

// Seule la liste porte le nom du quiz, même supprimé depuis (hub US-010 CA-15, décision #304 du hub).
interface ListedGameResponse extends GameResponse {
    quiz_name: string;
}

interface GameListResponse {
    data: ListedGameResponse[];
    page: number;
    total: number;
    total_pages: number;
}

interface ResultsResponse {
    status: 'COMPLETED' | 'IN_ERROR';
    ranking: { rank: number; order: number; name: string; score: number; total_time_ms: number }[];
    questions: { question_id: string; answers: { participant_order: number; answer: string; points_earned: number }[] }[];
}

// Les résultats d'une partie terminée, tels que l'écran des résultats les lit (US-ANG-008 CA-43) : seul ce que l'écran affiche est gardé.
export interface GameResultsData {
    status: 'COMPLETED' | 'IN_ERROR';
    ranking: { rank: number; order: number; name: string; score: number; totalTimeMs: number }[];
    questions: { questionId: string; answers: { participantOrder: number; answer: string; pointsEarned: number }[] }[];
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
                games: response.data.map(({ id, quiz_id, quiz_name, status, created_at, participants }) => ({
                    id,
                    quizId: quiz_id,
                    quizName: quiz_name,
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

    getResults(id: string): Promise<GameResultsData> {
        return firstValueFrom(
            this.http
                .get<ResultsResponse>(`/api/v1/games/${id}/results`)
                .pipe(map(({ status, ranking, questions }) => ({
                    status,
                    ranking: ranking.map(({ rank, order, name, score, total_time_ms }) => ({ rank, order, name, score, totalTimeMs: total_time_ms })),
                    questions: questions.map(({ question_id, answers }) => ({
                        questionId: question_id,
                        answers: answers.map(({ participant_order, answer, points_earned }) => ({ participantOrder: participant_order, answer, pointsEarned: points_earned }))
                    }))
                }))),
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

    // Seul le participant nommé part : le hub laisse les autres comme ils sont (US-010 CA-37).
    renameParticipant(id: string, order: number, name: string): Promise<void> {
        return firstValueFrom(this.http.patch<void>(`/api/v1/games/${id}`, { participants: [{ order, name }] }).pipe(map(() => undefined)));
    }

    delete(id: string): Promise<void> {
        return firstValueFrom(this.http.delete<void>(`/api/v1/games/${id}`).pipe(map(() => undefined)));
    }
}
