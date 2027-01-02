import { randomUUID } from 'node:crypto';
import { environment } from '../src/environments/environment.development';

// Le vrai hub (quiz-live-server), en TLS (US-ANG-013). L'application de développement le joint par le proxy de `ng serve`, REST et
// WebSocket ; les tests lui parlent en direct : ils y créent leurs données (compte administrateur d'`environment.development.ts`) et
// y branchent leurs faux buzzers.
export const HUB_PORT = 3000;
const HUB_ORIGIN = `https://localhost:${HUB_PORT}`;
const HUB_API_URL = `${HUB_ORIGIN}/api/v1`;
export const HUB_HEALTH_URL = `${HUB_API_URL}/health`;
export const HUB_WS_URL = `wss://localhost:${HUB_PORT}/ws`;
// La socket de l'application, telle que la page l'ouvre : vers le proxy, jamais vers le hub.
export const APP_WS_URL = environment.wsUrl;

// Le certificat du hub est auto-signé : `fetch` et `WebSocket` de Node ne le vérifient pas, dans le seul processus des tests (`ng serve`
// n'en hérite pas : c'est la configuration de son proxy qui est prouvée). `pinHubCertificate` contrôle l'empreinte.
process.env['NODE_TLS_REJECT_UNAUTHORIZED'] = '0';

const LETTERS = 'ABCD';

// Le compte d'un buzzer seedé du hub : `quiz_buzzer_NN`, mot de passe `buzz-NN-pass` (le seul endroit d'`e2e/` qui porte cette
// convention ; le job `e2e` et le README la recopient pour seeder le hub). L'administrateur est celui d'`environment.development.ts`.
export function buzzerAccount(number: string): { username: string; password: string } {
    return { username: `quiz_buzzer_${number}`, password: `buzz-${number}-pass` };
}

// Le jeton d'un compte seedé du hub (POST /api/v1/token).
export async function tokenOf(username: string, password: string): Promise<string> {
    const { token } = await post<{ token: string }>('/token', { username, password });
    return token;
}

async function post<T>(path: string, body: unknown, token?: string): Promise<T> {
    const response = await fetch(`${HUB_API_URL}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(token === undefined ? {} : { authorization: `Bearer ${token}` }) },
        body: JSON.stringify(body),
    });
    if (!response.ok) {
        throw new Error(`POST ${path} answered ${response.status}: ${await response.text()}`);
    }
    return response.json() as Promise<T>;
}

export interface ShortQuiz {
    quizId: string;
    quizName: string;
    // `correctAnswer` est le choix de `correctLetter`, déduit une fois ici.
    mcq: { id: string; title: string; choices: string[]; correctLetter: string; correctAnswer: string; wrongLetter: string; points: number; timeLimit: number };
    speed: { id: string; title: string; answer: string; points: number; timeLimit: number };
    // Les MCQ qui complètent le quiz jusqu'au minimum du hub, mêmes choix et même bonne réponse que la première.
    fillerTitles: string[];
}

export interface ShortGame extends ShortQuiz {
    id: string;
    // Deux participants au moins ; le N-ième prend le buzzer connecté au rang N (US-ANG-007 CA-9).
    participants: [string, string, ...string[]];
}

// Le hub refuse un quiz de moins de 10 questions (US-008) : la partie la plus courte en a 10.
const MIN_QUIZ_QUESTIONS = 10;

// Le quiz d'une partie courte, sans la partie : une MCQ, une SPEED, puis des MCQ de remplissage jusqu'au minimum du hub. Les noms portent un suffixe propre au
// passage : le hub refuse les thèmes, titres de question et noms de quiz en double, et peut déjà contenir des données.
// `mcqTimeLimit` : le temps des MCQ en secondes (5 au moins pour le hub) ; un scénario où un joueur ne vote pas attend la fin de ce temps
// avant de pouvoir corriger. `mcqTitle` : le titre de la première MCQ, sans le suffixe du passage (un titre long fait grandir la bande question).
// `choices` : les quatre propositions des MCQ (40 caractères au plus pour le hub ; des propositions longues font grandir la bande question).
export async function createShortQuiz(
    mcqTimeLimit = 20,
    mcqTitle = "Quelle est la capitale de l'Italie ?",
    choices = ['Milan', 'Rome', 'Naples', 'Turin'],
): Promise<ShortQuiz> {
    const run = randomUUID().slice(0, 8);
    const token = await tokenOf(environment.username, environment.password);
    const correctLetter = 'B';
    const quiz = {
        quizName: `E2E quiz ${run}`,
        mcq: {
            title: `${mcqTitle} (${run})`,
            choices,
            correctLetter,
            correctAnswer: choices[LETTERS.indexOf(correctLetter)],
            wrongLetter: 'C',
            points: 30,
            timeLimit: mcqTimeLimit,
        },
        speed: { title: `Quelle planète est surnommée la planète rouge ? (${run})`, answer: 'Mars', points: 40, timeLimit: 30 },
        fillerTitles: Array.from({ length: MIN_QUIZ_QUESTIONS - 2 }, (_, index) => `Question de remplissage ${index + 3} (${run})`),
    };
    const theme = await post<{ id: string }>('/themes', { name: `E2E ${run}` }, token);
    const createMcq = (title: string) => post<{ id: string }>('/questions', {
        type: 'MCQ', theme_id: theme.id, title, choices: quiz.mcq.choices,
        correct_answer: quiz.mcq.correctAnswer,
        level: 3, time_limit: quiz.mcq.timeLimit, points: quiz.mcq.points,
    }, token);
    const mcq = await createMcq(quiz.mcq.title);
    const speed = await post<{ id: string }>('/questions', {
        type: 'SPEED', theme_id: theme.id, title: quiz.speed.title, correct_answer: quiz.speed.answer,
        level: 2, time_limit: quiz.speed.timeLimit, points: quiz.speed.points,
    }, token);
    const fillers = [];
    for (const title of quiz.fillerTitles) {
        fillers.push(await createMcq(title));
    }
    const questionIds = [mcq, speed, ...fillers].map(({ id }) => id);
    const { id: quizId } = await post<{ id: string }>('/quizzes', { name: quiz.quizName, question_ids: questionIds }, token);
    return { ...quiz, quizId, mcq: { id: mcq.id, ...quiz.mcq }, speed: { id: speed.id, ...quiz.speed } };
}

// Une partie PENDING de ce quiz. Dès qu'elle existe, le hub refuse de modifier ses questions et leurs médias (409 QUESTION_IN_GAME,
// hub US-005 CA-43a et US-016 CA-14a) : ce qu'un scénario leur change passe avant.
export async function createGame(quiz: ShortQuiz, participants: ShortGame['participants'] = ['Alice', 'Bob']): Promise<ShortGame> {
    const token = await tokenOf(environment.username, environment.password);
    const { id } = await post<{ id: string }>('/games', { quiz_id: quiz.quizId, participants }, token);
    return { ...quiz, id, participants };
}

// Le quiz et sa partie d'un coup, pour les scénarios qui ne touchent pas aux questions.
export async function createShortGame(
    mcqTimeLimit?: number, participants?: ShortGame['participants'], mcqTitle?: string, choices?: string[],
): Promise<ShortGame> {
    return createGame(await createShortQuiz(mcqTimeLimit, mcqTitle, choices), participants);
}

// Supprime la partie (DELETE /api/v1/games/:id), qu'elle soit encore active ou non : un scénario rouge ne laisse pas au
// suivant une partie active que le hub opposerait à sa création (409). `404` (déjà supprimée, par l'abandon) est attendu.
export async function deleteGame(id: string): Promise<void> {
    const token = await tokenOf(environment.username, environment.password);
    const response = await fetch(`${HUB_API_URL}/games/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    if (response.status !== 204 && response.status !== 404) {
        throw new Error(`DELETE /games/${id} answered ${response.status}: ${await response.text()}`);
    }
}

// Finit une partie ouverte sans la jouer (PATCH /api/v1/games/:id, hub US-010 CA-36) : elle est `COMPLETED` comme une partie jouée.
export async function completeGame(id: string): Promise<void> {
    const token = await tokenOf(environment.username, environment.password);
    const response = await fetch(`${HUB_API_URL}/games/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: 'COMPLETED' }),
    });
    if (!response.ok) {
        throw new Error(`PATCH /games/${id} answered ${response.status}: ${await response.text()}`);
    }
}

// Un jingle de plus au hub (POST /api/v1/sounds) : un wav de 0,1 s de silence, le nom propre au passage. Rend de quoi le supprimer.
export async function createJingle(): Promise<{ id: string; name: string }> {
    const token = await tokenOf(environment.username, environment.password);
    const name = `Jingle ${randomUUID().slice(0, 8)}`;
    const samples = 800;
    const wav = Buffer.alloc(44 + samples);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(36 + samples, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20); // PCM
    wav.writeUInt16LE(1, 22); // mono
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(8000, 28);
    wav.writeUInt16LE(1, 32);
    wav.writeUInt16LE(8, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(samples, 40);
    wav.fill(128, 44);
    const body = new FormData();
    body.append('name', name);
    body.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'silence.wav');
    const response = await fetch(`${HUB_API_URL}/sounds`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body });
    if (!response.ok) {
        throw new Error(`POST /sounds answered ${response.status}: ${await response.text()}`);
    }
    return { id: (await response.json() as { id: string }).id, name };
}

// Supprime le jingle (DELETE /api/v1/sounds/:id) ; `404` (déjà supprimé) est attendu.
export async function deleteJingle(id: string): Promise<void> {
    const token = await tokenOf(environment.username, environment.password);
    const response = await fetch(`${HUB_API_URL}/sounds/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    if (response.status !== 204 && response.status !== 404) {
        throw new Error(`DELETE /sounds/${id} answered ${response.status}: ${await response.text()}`);
    }
}

// Le statut de la partie lu par le hub (GET /api/v1/games/:id) : ce que la liste montrera au prochain chargement.
export async function gameStatus(id: string): Promise<string> {
    const token = await tokenOf(environment.username, environment.password);
    const response = await fetch(`${HUB_API_URL}/games/${id}`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) {
        throw new Error(`GET /games/${id} answered ${response.status}: ${await response.text()}`);
    }
    const { status } = await response.json() as { status: string };
    return status;
}

// L'empreinte de son certificat que le hub publie (GET /api/v1/certificate/fingerprint, US-024 CA-9 du hub).
export async function publishedFingerprint(): Promise<string> {
    const token = await tokenOf(environment.username, environment.password);
    const response = await fetch(`${HUB_API_URL}/certificate/fingerprint`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) {
        throw new Error(`GET /certificate/fingerprint answered ${response.status}: ${await response.text()}`);
    }
    const { fingerprint } = await response.json() as { fingerprint: string };
    return fingerprint;
}

export interface BankQuestion {
    id: string;
    title: string;
}

// Une question SPEED seule, dans un thème à elle (les noms portent un suffixe propre au passage : le hub refuse les doublons),
// sans partie ni quiz : de quoi ouvrir le formulaire d'édition d'une question.
export async function createBankQuestion(): Promise<BankQuestion> {
    const run = randomUUID().slice(0, 8);
    const token = await tokenOf(environment.username, environment.password);
    const theme = await post<{ id: string }>('/themes', { name: `E2E ${run}` }, token);
    const title = `Quelle est la plus haute montagne du monde ? (${run})`;
    const { id } = await post<{ id: string }>('/questions', {
        type: 'SPEED', theme_id: theme.id, title, correct_answer: 'Everest', level: 2, time_limit: 20, points: 10,
    }, token);
    return { id, title };
}

// Les chemins de média que le hub garde pour la question (GET /api/v1/questions/:id) : ce que le formulaire montrera au prochain chargement.
export async function mediaPathsOf(id: string): Promise<{ image: string | null; audio: string | null }> {
    const token = await tokenOf(environment.username, environment.password);
    const response = await fetch(`${HUB_API_URL}/questions/${id}`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) {
        throw new Error(`GET /questions/${id} answered ${response.status}: ${await response.text()}`);
    }
    const { image_path, audio_path } = await response.json() as { image_path: string | null; audio_path: string | null };
    return { image: image_path, audio: audio_path };
}

// Ce que le hub garde d'un média : son type et son poids, lus à son chemin (`/uploads` ne se sert qu'avec un jeton).
export async function storedMediaOf(path: string): Promise<{ type: string; size: number }> {
    const token = await tokenOf(environment.username, environment.password);
    const response = await fetch(`${HUB_ORIGIN}${path}`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) {
        throw new Error(`GET ${path} answered ${response.status}`);
    }
    return { type: response.headers.get('content-type') ?? '', size: (await response.arrayBuffer()).byteLength };
}

// Envoie un média à une question (POST /api/v1/questions/:id/media), comme le formulaire le fait : de quoi préparer un scénario de partie.
export async function attachMedia(id: string, type: 'image' | 'audio', file: Buffer): Promise<void> {
    const token = await tokenOf(environment.username, environment.password);
    const body = new FormData();
    body.append('type', type);
    body.append('file', new Blob([new Uint8Array(file)], { type: type === 'image' ? 'image/jpeg' : 'audio/wav' }), type === 'image' ? 'image.jpg' : 'son.wav');
    const response = await fetch(`${HUB_API_URL}/questions/${id}/media`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body });
    if (!response.ok) {
        throw new Error(`POST /questions/${id}/media answered ${response.status}: ${await response.text()}`);
    }
}

// Trois questions SPEED d'un même thème, de durées et de points différents, sans le suffixe du passage dans la valeur filtrée :
// de quoi filtrer la banque sans dépendre de ce que la base contient déjà.
export async function createFilterBank(): Promise<{ themeId: string; short: string; medium: string; long: string }> {
    const run = randomUUID().slice(0, 8);
    const token = await tokenOf(environment.username, environment.password);
    const theme = await post<{ id: string }>('/themes', { name: `E2E ${run}` }, token);
    const bank = {
        short: `Quelle est la couleur du ciel par beau temps ? (${run})`,
        medium: `Combien de côtés compte un hexagone régulier ? (${run})`,
        long: `Quel fleuve traverse la ville de Budapest ? (${run})`,
    };
    const create = (title: string, time_limit: number, points: number) => post('/questions', {
        type: 'SPEED', theme_id: theme.id, title, correct_answer: 'Réponse', level: 2, time_limit, points,
    }, token);
    await create(bank.short, 10, 5);
    await create(bank.medium, 30, 20);
    await create(bank.long, 60, 45);
    return { themeId: theme.id, ...bank };
}

export interface MixedBank {
    themeId: string;
    otherThemeId: string;
    // Du thème `themeId` : une MCQ de niveau 1, une SPEED de niveau 3, une MCQ de niveau 5 ; du thème `otherThemeId` : une SPEED de niveau 3.
    easyMcq: string;
    speed: string;
    hardMcq: string;
    otherSpeed: string;
}

// Deux thèmes, deux types et trois niveaux, de quoi filtrer la banque par thème, type et niveau sans dépendre de ce que la base contient déjà.
export async function createMixedBank(): Promise<MixedBank> {
    const run = randomUUID().slice(0, 8);
    const token = await tokenOf(environment.username, environment.password);
    const theme = await post<{ id: string }>('/themes', { name: `E2E ${run}` }, token);
    const otherTheme = await post<{ id: string }>('/themes', { name: `E2E bis ${run}` }, token);
    const bank = {
        easyMcq: `Quelle est la capitale de la France ? (${run})`,
        speed: `Quel animal est le roi de la jungle ? (${run})`,
        hardMcq: `Quel est le symbole chimique de l'or ? (${run})`,
        otherSpeed: `Combien de jours compte une semaine ? (${run})`,
    };
    const choices = ['Paris', 'Lyon', 'Nice', 'Lille'];
    const mcq = (themeId: string, title: string, level: number) => post('/questions', {
        type: 'MCQ', theme_id: themeId, title, choices, correct_answer: choices[0], level, time_limit: 20, points: 10,
    }, token);
    const speed = (themeId: string, title: string, level: number) => post('/questions', {
        type: 'SPEED', theme_id: themeId, title, correct_answer: 'Réponse', level, time_limit: 20, points: 10,
    }, token);
    await mcq(theme.id, bank.easyMcq, 1);
    await speed(theme.id, bank.speed, 3);
    await mcq(theme.id, bank.hardMcq, 5);
    await speed(otherTheme.id, bank.otherSpeed, 3);
    return { themeId: theme.id, otherThemeId: otherTheme.id, ...bank };
}

// Un thème créé côté hub (POST /api/v1/themes), avec une question SPEED si `withQuestion` : de quoi refuser sa suppression (409).
// Le nom est donné tel quel : le hub le veut unique, commençant par une majuscule, de 3 à 40 caractères.
export async function createTheme(name: string, withQuestion = false): Promise<string> {
    const token = await tokenOf(environment.username, environment.password);
    const theme = await post<{ id: string }>('/themes', { name }, token);
    if (withQuestion) {
        await post('/questions', {
            type: 'SPEED', theme_id: theme.id, title: `Quelle est la capitale de la Norvège ? (${name})`, correct_answer: 'Oslo', level: 2, time_limit: 20, points: 10,
        }, token);
    }
    return theme.id;
}

export interface QuizSearchBank {
    // Le texte propre au passage : tous les noms des trois quiz le portent, et aucun autre quiz de la base.
    run: string;
    // Deux quiz qui portent « volcans » (le second à la suite du premier), un troisième qui n'en parle pas.
    volcans: string;
    volcansBis: string;
    oceans: string;
}

// Trois quiz de dix questions chacun (le minimum du hub, US-008), les mêmes questions partagées : sept MCQ de niveau 1 et trois de niveau 3,
// dont deux SPEED : de quoi chercher des quiz par leur nom sans dépendre de ce que la base contient déjà, et lire leurs badges de niveau.
export async function createQuizSearchBank(): Promise<QuizSearchBank> {
    const run = randomUUID().slice(0, 8);
    const token = await tokenOf(environment.username, environment.password);
    const theme = await post<{ id: string }>('/themes', { name: `E2E ${run}` }, token);
    const choices = ['Paris', 'Lyon', 'Nice', 'Lille'];
    const questionIds: string[] = [];
    for (let index = 0; index < MIN_QUIZ_QUESTIONS; index++) {
        const level = index < 7 ? 1 : 3;
        const speed = index >= 8;
        const { id } = await post<{ id: string }>('/questions', {
            theme_id: theme.id, title: `Question de recherche ${index + 1} (${run})`, level, time_limit: 20, points: 10,
            ...(speed ? { type: 'SPEED', correct_answer: 'Réponse' } : { type: 'MCQ', choices, correct_answer: choices[0] }),
        }, token);
        questionIds.push(id);
    }
    const bank = { run, volcans: `E2E ${run} Volcans`, volcansBis: `E2E ${run} Volcans et geysers`, oceans: `E2E ${run} Océans` };
    for (const name of [bank.volcans, bank.volcansBis, bank.oceans]) {
        await post('/quizzes', { name, question_ids: questionIds }, token);
    }
    return bank;
}

// Dix questions (le minimum d'un quiz, US-008) plus anciennes que cent autres, dans un thème à elles : aucune des dix n'est dans la
// première page de 100 que le hub rend, des plus récentes aux plus anciennes. Rend les titres des dix.
export async function createQuestionsBeyondTheFirstHundred(): Promise<string[]> {
    const run = randomUUID().slice(0, 8);
    const token = await tokenOf(environment.username, environment.password);
    const theme = await post<{ id: string }>('/themes', { name: `E2E ${run}` }, token);
    const create = (title: string) => post('/questions', {
        type: 'SPEED', theme_id: theme.id, title, correct_answer: 'Réponse', level: 2, time_limit: 20, points: 10,
    }, token);
    const oldest = Array.from({ length: MIN_QUIZ_QUESTIONS }, (_, index) => `Question ancienne ${index + 1} (${run})`);
    await Promise.all(oldest.map(create));
    await Promise.all(Array.from({ length: 100 }, (_, index) => create(`Question récente ${index + 1} (${run})`)));
    return oldest;
}
