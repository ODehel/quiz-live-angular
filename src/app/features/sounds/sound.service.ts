import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PagedResponse } from '../quizzes/quiz.service';

// Un jingle tel que le hub le rend (US-ANG-005, « Interface `Sound` ») ; `url` est relative.
export interface Sound {
    id: string;
    name: string;
    filename: string;
    url: string;
    created_at: string;
}

@Injectable({ providedIn: 'root' })
export class SoundService {
    private readonly http = inject(HttpClient);

    getAll({ page, limit }: { page: number; limit: number }): Observable<PagedResponse<Sound>> {
        return this.http.get<PagedResponse<Sound>>('/api/v1/sounds', { params: { page, limit } });
    }
}
