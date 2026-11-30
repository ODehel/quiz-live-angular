import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class QuizService {
    private readonly http = inject(HttpClient);

    list(): Observable<unknown> {
        return this.http.get('/api/v1/quizzes', { params: { limit: 100 } });
    }
}
