import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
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

    // Interface publique de la spec : un paramètre absent n'est pas envoyé, le hub applique son défaut (page 1, 20 par page).
    getAll(params: { page?: number; limit?: number } = {}): Observable<PagedResponse<Sound>> {
        return this.http.get<PagedResponse<Sound>>('/api/v1/sounds', { params });
    }

    // `POST` en `multipart/form-data` (`name`, `file`) ; le refus du hub remonte tel quel, le dialogue lit son code (US-ANG-005 CA-6 à CA-8).
    // Le fichier part typé `audio/wav`, le seul type que le hub accepte, quel que soit celui que le navigateur lui a donné (#225).
    upload(name: string, file: File): Promise<Sound> {
        const body = new FormData();
        body.append('name', name);
        body.append('file', new File([file], file.name, { type: 'audio/wav' }));
        return firstValueFrom(this.http.post<Sound>('/api/v1/sounds', body));
    }

    // `204` attendu, réponse non lue (US-ANG-005 CA-10).
    async delete(id: string): Promise<void> {
        await firstValueFrom(this.http.delete(`/api/v1/sounds/${id}`));
    }
}
