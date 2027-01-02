import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, forkJoin, map, Observable, of, switchMap } from 'rxjs';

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
    // Les chemins relatifs des médias (`/uploads/questions/…`), `null` sans fichier (US-ANG-003 CA-34, CA-37).
    imagePath: string | null;
    audioPath: string | null;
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
    image_path?: string | null;
    audio_path?: string | null;
}

// Ce que le hub rend d'un envoi de média : les deux chemins de la question (hub US-016 CA-1, CA-2).
interface MediaUploadResponse {
    image_path: string | null;
    audio_path: string | null;
}

export type QuestionMediaKind = 'image' | 'audio';

// Les filtres du hub (US-006) que la liste expose ; le niveau n'est qu'une plage, jamais `level` exact (US-ANG-003 CA-6).
export interface QuestionFilters {
    themeId?: string;
    type?: QuestionType;
    levelMin?: number;
    levelMax?: number;
    timeLimitMin?: number;
    timeLimitMax?: number;
    pointsMin?: number;
    pointsMax?: number;
}

// Le nom que le hub donne à chaque filtre.
const FILTER_PARAMS: Record<keyof QuestionFilters, string> = {
    themeId: 'theme_id',
    type: 'type',
    levelMin: 'level_min',
    levelMax: 'level_max',
    timeLimitMin: 'time_limit_min',
    timeLimitMax: 'time_limit_max',
    pointsMin: 'points_min',
    pointsMax: 'points_max'
};

// Seuls les filtres posés partent dans la requête, sous les noms du hub.
function filterParams(filters: QuestionFilters): Record<string, string | number> {
    return Object.fromEntries((Object.keys(FILTER_PARAMS) as (keyof QuestionFilters)[])
        .flatMap(key => (filters[key] === undefined ? [] : [[FILTER_PARAMS[key], filters[key]]])));
}

// Le type que le hub exige de la partie `file` de chaque média (hub US-016 CA-9).
const MEDIA_TYPES: Record<QuestionMediaKind, string> = { image: 'image/jpeg', audio: 'audio/wav' };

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

    // Toutes les questions, lues par pages de `QUIZ_BANK_PAGE_SIZE` (US-ANG-011 CA-1, CA-12) : la première dit combien suivent, les autres partent ensemble.
    listForQuiz(): Observable<{ questions: QuizBankQuestion[]; total: number }> {
        return this.quizBankPage(1).pipe(
            switchMap(first => forkJoin([
                of(first),
                ...Array.from({ length: first.total_pages - 1 }, (_, index) => this.quizBankPage(index + 2))
            ])),
            map(pages => ({
                questions: pages.flatMap(page => page.data).map(({ id, title, type, level }) => ({ id, title, type, level })),
                total: pages[0].total
            }))
        );
    }

    private quizBankPage(page: number): Observable<QuestionListResponse> {
        return this.http.get<QuestionListResponse>('/api/v1/questions', { params: { page, limit: QUIZ_BANK_PAGE_SIZE } });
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
            .pipe(map(({ type, theme_id, title, choices, correct_answer, level, time_limit, points, image_path, audio_path }) => ({
                type,
                themeId: theme_id,
                title,
                ...(type === 'MCQ' ? { choices } : {}),
                correctAnswer: correct_answer,
                level,
                timeLimit: time_limit,
                points,
                imagePath: image_path ?? null,
                audioPath: audio_path ?? null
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

    // `POST` en `multipart/form-data` (`type`, `file`) ; rend le chemin que le hub a gardé pour ce type (US-ANG-003 CA-36).
    // Le fichier part typé comme le hub l'accepte, quel que soit le type que le navigateur lui a donné (hub US-016 CA-9).
    async uploadMedia(id: string, kind: QuestionMediaKind, file: File): Promise<string | null> {
        const body = new FormData();
        body.append('type', kind);
        body.append('file', new File([file], file.name, { type: MEDIA_TYPES[kind] }));
        const response = await firstValueFrom(this.http.post<MediaUploadResponse>(`/api/v1/questions/${id}/media`, body));
        return kind === 'image' ? response.image_path : response.audio_path;
    }

    // `204` attendu, réponse non lue (US-ANG-003 CA-38).
    async deleteMedia(id: string, kind: QuestionMediaKind): Promise<void> {
        await firstValueFrom(this.http.delete(`/api/v1/questions/${id}/media/${kind}`));
    }

    // Le hub ne sert `/uploads` qu'avec un jeton : une balise `img` n'en envoie pas, la lecture passe par `HttpClient` (CA-39).
    readMedia(path: string): Promise<Blob> {
        return firstValueFrom(this.http.get(path, { responseType: 'blob' }));
    }
}
