import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class GameService {
    private readonly http = inject(HttpClient);

    create(quizId: string, participants: string[]): Promise<unknown> {
        return firstValueFrom(this.http.post('/api/v1/games', { quiz_id: quizId, participants }));
    }
}
