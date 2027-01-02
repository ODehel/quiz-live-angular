import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';

export interface QuizSummary {
    id: string;
    name: string;
}

interface QuizListResponse {
    data: { id: string; name: string }[];
}

export interface QuizDetail {
    name: string;
    question_ids: string[];
}

// Ce que le hub reçoit pour créer un quiz (US-ANG-011 CA-16) : le nom normalisé et les questions dans l'ordre de la sélection.
export interface CreateQuizDto {
    name: string;
    question_ids: string[];
}

// Questions d'un niveau par type.
export interface LevelCounts {
    MCQ: number;
    SPEED: number;
}

// `by_level` : clés "1" à "5", toujours les cinq niveaux, vides compris (hub US-008 CA-19).
interface QuizQuestionSummary {
    total: number;
    by_level: Record<string, LevelCounts>;
}

export interface Quiz {
    id: string;
    name: string;
    created_at: string;
    last_updated_at: string | null;
    question_summary: QuizQuestionSummary;
}

export interface QuizFilters {
    page: number;
    limit: number;
    // Le texte cherché dans le nom ; absent ou vide, rien n'est filtré (US-ANG-004 CA-5, CA-6).
    name?: string;
}

export interface PagedResponse<T> {
    data: T[];
    page: number;
    limit: number;
    total: number;
    total_pages: number;
}

@Injectable({ providedIn: 'root' })
export class QuizService {
    private readonly http = inject(HttpClient);

    list(): Observable<QuizSummary[]> {
        return this.http
            .get<QuizListResponse>('/api/v1/quizzes', { params: { limit: 100 } })
            .pipe(map(response => response.data.map(({ id, name }) => ({ id, name }))));
    }

    // Liste paginée des quiz, distincte de `list()` (l'index { id, name } des 100 plus récents).
    getAll({ page, limit, name }: QuizFilters): Observable<PagedResponse<Quiz>> {
        const params: Record<string, string | number> = name ? { page, limit, name } : { page, limit };
        return this.http.get<PagedResponse<Quiz>>('/api/v1/quizzes', { params });
    }

    // Le total des quiz, lu d'une page d'un seul quiz (compteur de la sidebar, métrique du dashboard).
    count(): Observable<number> {
        return this.getAll({ page: 1, limit: 1 }).pipe(map(page => page.total));
    }

    getById(id: string): Observable<QuizDetail> {
        return this.http
            .get<QuizDetail>(`/api/v1/quizzes/${id}`)
            .pipe(map(({ name, question_ids }) => ({ name, question_ids })));
    }

    // La réponse du hub n'est pas lue : le formulaire ne s'intéresse qu'au succès ou au refus ; le refus remonte tel quel, le composant lit son code (décision #206 point 12).
    async create(dto: CreateQuizDto): Promise<void> {
        await firstValueFrom(this.http.post('/api/v1/quizzes', dto));
    }

    // Le quiz entier est envoyé, jamais `id` ; réponse non lue, refus remonté tel quel (US-ANG-011 CA-21, décision #206 point 12).
    async update(id: string, dto: CreateQuizDto): Promise<void> {
        await firstValueFrom(this.http.put(`/api/v1/quizzes/${id}`, dto));
    }

    // La réponse `204` n'est pas lue ; le refus du hub remonte tel quel, la liste lit son code (US-ANG-004 CA-12).
    async delete(id: string): Promise<void> {
        await firstValueFrom(this.http.delete(`/api/v1/quizzes/${id}`));
    }
}
