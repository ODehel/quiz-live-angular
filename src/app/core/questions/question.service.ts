import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';

export type QuestionType = 'MCQ' | 'SPEED';

// La taille de la page que le formulaire de quiz lit : la plus grande que le hub donne (US-ANG-011 CA-1, CA-12).
export const QUIZ_BANK_PAGE_SIZE = 100;

export interface Question {
    id: string;
    themeId: string;
    title: string;
    type: QuestionType;
    level: number;
    timeLimit: number;
    points: number;
    imagePath: string | null;
    audioPath: string | null;
}

// Ce que le hub reçoit pour créer une question (US-ANG-003 CA-27) : `choices` pour une MCQ seulement.
export interface CreateQuestionDto {
    type: QuestionType;
    theme_id: string;
    title: string;
    choices?: [string, string, string, string];
    correct_answer: string;
    level: number;
    time_limit: number;
    points: number;
}

// Ce que le maître de jeu lit d'une question en jeu : sa réponse attendue (décision #138), ses points et son thème pour l'en-tête (CA-53).
interface QuestionDetail {
    correct_answer: string;
    points: number;
    theme_id: string;
}

// Ce que le formulaire d'édition lit d'une question : tout ce qu'il peut renvoyer, `choices` pour une MCQ seulement (US-ANG-003 CA-14).
export interface QuestionContent {
    type: QuestionType;
    themeId: string;
    title: string;
    choices?: [string, string, string, string];
    correctAnswer: string;
    level: number;
    timeLimit: number;
    points: number;
}

// Ce que le formulaire de quiz lit d'une question : de quoi la reconnaître et la cocher (US-ANG-011 CA-6).
export interface QuizBankQuestion {
    id: string;
    title: string;
    type: QuestionType;
    level: number;
}

export interface QuestionList {
    questions: Question[];
    page: number;
    total: number;
    totalPages: number;
}

interface QuestionListResponse {
    data: {
        id: string;
        theme_id: string;
        title: string;
        type: QuestionType;
        level: number;
        time_limit: number;
        points: number;
        image_path: string | null;
        audio_path: string | null;
    }[];
    page: number;
    total: number;
    total_pages: number;
}

interface QuestionReadResponse {
    theme_id: string;
    title: string;
    type: QuestionType;
    choices: [string, string, string, string];
    correct_answer: string;
    level: number;
    time_limit: number;
    points: number;
}

// Les filtres du hub (US-006) que la liste expose ; le niveau n'est qu'une plage, jamais `level` exact (US-ANG-003 CA-6).
export interface QuestionFilters {
    themeId?: string;
    type?: QuestionType;
    levelMin?: number;
    levelMax?: number;
}

// Seuls les filtres posés partent dans la requête, sous les noms du hub.
function filterParams({ themeId, type, levelMin, levelMax }: QuestionFilters): Record<string, string | number> {
    return {
        ...(themeId !== undefined && { theme_id: themeId }),
        ...(type !== undefined && { type }),
        ...(levelMin !== undefined && { level_min: levelMin }),
        ...(levelMax !== undefined && { level_max: levelMax })
    };
}

@Injectable({ providedIn: 'root' })
export class QuestionService {
    private readonly http = inject(HttpClient);

    count(): Observable<number> {
        return this.http
            .get<QuestionListResponse>('/api/v1/questions', { params: { limit: 1 } })
            .pipe(map(response => response.total));
    }

    list(page = 1, filters: QuestionFilters = {}): Observable<QuestionList> {
        return this.http
            .get<QuestionListResponse>('/api/v1/questions', { params: { page, limit: 20, ...filterParams(filters) } })
            .pipe(map(response => ({
                questions: response.data.map(({ id, theme_id, title, type, level, time_limit, points, image_path, audio_path }) => ({
                    id,
                    themeId: theme_id,
                    title,
                    type,
                    level,
                    timeLimit: time_limit,
                    points,
                    imagePath: image_path,
                    audioPath: audio_path
                })),
                page: response.page,
                total: response.total,
                totalPages: response.total_pages
            })));
    }

    // Une page de `QUIZ_BANK_PAGE_SIZE` questions (US-ANG-011 CA-1) ; distincte de `list(page)` pour ne pas changer ce que reçoit `QuestionList`.
    listForQuiz(): Observable<{ questions: QuizBankQuestion[]; total: number }> {
        return this.http
            .get<QuestionListResponse>('/api/v1/questions', { params: { page: 1, limit: QUIZ_BANK_PAGE_SIZE } })
            .pipe(map(response => ({
                questions: response.data.map(({ id, title, type, level }) => ({ id, title, type, level })),
                total: response.total
            })));
    }

    getById(id: string): Observable<QuestionDetail> {
        return this.http
            .get<QuestionDetail>(`/api/v1/questions/${id}`)
            .pipe(map(({ correct_answer, points, theme_id }) => ({ correct_answer, points, theme_id })));
    }

    // Lecture complète pour l'édition : distincte de `getById`, que `Play` lit pour la réponse attendue, les points et le thème (décision #138, CA-53).
    read(id: string): Observable<QuestionContent> {
        return this.http
            .get<QuestionReadResponse>(`/api/v1/questions/${id}`)
            .pipe(map(({ type, theme_id, title, choices, correct_answer, level, time_limit, points }) => ({
                type,
                themeId: theme_id,
                title,
                ...(type === 'MCQ' ? { choices } : {}),
                correctAnswer: correct_answer,
                level,
                timeLimit: time_limit,
                points
            })));
    }

    // La réponse du hub n'est pas lue : le formulaire ne s'intéresse qu'au succès ou au refus (décision #209).
    async create(dto: CreateQuestionDto): Promise<void> {
        await firstValueFrom(this.http.post('/api/v1/questions', dto));
    }

    // La question entière, comme le `PUT` du hub la veut ; sa réponse n'est pas lue non plus (CA-30).
    async update(id: string, dto: CreateQuestionDto): Promise<void> {
        await firstValueFrom(this.http.put(`/api/v1/questions/${id}`, dto));
    }

    // La réponse `204` n'est pas lue ; le refus du hub remonte tel quel, la liste lit son code (CA-12).
    async delete(id: string): Promise<void> {
        await firstValueFrom(this.http.delete(`/api/v1/questions/${id}`));
    }
}
