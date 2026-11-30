import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { CreatedGame, StartedGame } from '../../core/game-state/game-state.service';

interface CreatedGameResponse {
    id: string;
    quiz_id: string;
    participants: { order: number; name: string }[];
}

@Injectable({ providedIn: 'root' })
export class GameService {
    private readonly http = inject(HttpClient);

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
