import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

export interface QuizSummary {
    id: string;
    name: string;
}

interface QuizListResponse {
    data: { id: string; name: string }[];
}

@Injectable({ providedIn: 'root' })
export class QuizService {
    private readonly http = inject(HttpClient);

    list(): Observable<QuizSummary[]> {
        return this.http
            .get<QuizListResponse>('/api/v1/quizzes', { params: { limit: 100 } })
            .pipe(map(response => response.data.map(({ id, name }) => ({ id, name }))));
    }
}
