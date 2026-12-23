import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';

export interface Theme {
    id: string;
    name: string;
    createdAt: string;
    lastUpdatedAt: string | null;
}

export interface ThemeList {
    themes: Theme[];
    total: number;
}

interface ThemeResponse { id: string; name: string; created_at: string; last_updated_at: string | null }

interface ThemeListResponse {
    data: ThemeResponse[];
    total: number;
}

function toTheme({ id, name, created_at, last_updated_at }: ThemeResponse): Theme {
    return { id, name, createdAt: created_at, lastUpdatedAt: last_updated_at };
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
    private readonly http = inject(HttpClient);

    // Le total des thèmes, lu d'une page d'un seul thème (compteur de la sidebar).
    count(): Observable<number> {
        return this.http
            .get<ThemeListResponse>('/api/v1/themes', { params: { limit: 1 } })
            .pipe(map(response => response.total));
    }

    // Le nom du thème de la question en jeu, pour l'en-tête du pilotage (US-ANG-008 CA-53) ; un échec du hub reste une erreur.
    getById(id: string): Observable<{ name: string }> {
        return this.http
            .get<ThemeResponse>(`/api/v1/themes/${id}`)
            .pipe(map(({ name }) => ({ name })));
    }

    // `201` attendu avec le thème créé ; le refus du hub remonte tel quel, le dialogue lit son code (US-ANG-009 CA-7, CA-8).
    async create(name: string): Promise<Theme> {
        return toTheme(await firstValueFrom(this.http.post<ThemeResponse>('/api/v1/themes', { name })));
    }

    // `200` attendu avec le thème mis à jour ; le hub n'accepte que `name` en plus de `id` (US-ANG-009 CA-14), le refus remonte tel quel.
    async rename(id: string, name: string): Promise<Theme> {
        return toTheme(await firstValueFrom(this.http.put<ThemeResponse>(`/api/v1/themes/${id}`, { name })));
    }

    // `204` attendu sans corps ; le refus du hub remonte tel quel, la liste lit son code (US-ANG-009 CA-19).
    async delete(id: string): Promise<void> {
        await firstValueFrom(this.http.delete(`/api/v1/themes/${id}`));
    }

    list(): Observable<ThemeList> {
        return this.http
            .get<ThemeListResponse>('/api/v1/themes', { params: { page: 1, limit: 100 } })
            .pipe(map(response => ({
                themes: response.data.map(toTheme),
                total: response.total
            })));
    }
}
