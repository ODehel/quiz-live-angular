import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { App } from './app';
import { appConfig } from './app.config';
import { guardAgainstUnhandledErrors, startAndOpenSocket } from './app.config.test-helpers';
import { MONOTONIC_CLOCK } from './core/clock/monotonic-clock';
import {
  buzzLocked, buzzUnlocked, gameCompleted, playerAnswered, questionChoices, questionOpen, questionResultSummary, questionTitle, speedResultSummary,
} from './core/game-state/game-state.test-helpers';
import { TIMER } from './core/timer/timer';
import { Toast } from './core/toast/toast';
import { WEB_SOCKET_CONSTRUCTOR } from './core/websocket/websocket.providers';
import { FakeSocket } from './core/websocket/websocket.test-helpers';
import { stubIconIn } from './shared/ui/icon/icon.test-helpers';

// Le quiz de départ de `scripts/seed-first-quiz.ps1`, tel que le hub le sert : un id de quiz, ses dix `question_ids`, dans l'ordre de la partie.
const QUIZ_ID = 'quiz-1';
const QUESTION_IDS = Array.from({ length: 10 }, (_, index) => `question-${index + 1}`);

// Les trois joueurs de la partie, leurs buzzers dans l'ordre de connexion : le hub donne le N-ième buzzer connecté au N-ième participant.
const SEATS = [
  { order: 1, name: 'Léa', buzzer: 'quiz_buzzer_01' },
  { order: 2, name: 'Tom', buzzer: 'quiz_buzzer_02' },
  { order: 3, name: 'Zoé', buzzer: 'quiz_buzzer_03' },
];

// Les temps et les points du quiz de départ : un QCM dure 20 s et vaut 10 points, une SPEED dure 15 s et en vaut 15.
const MCQ_TIME_LIMIT = 20;
const MCQ_POINTS = 10;
const SPEED_TIME_LIMIT = 15;
const SPEED_POINTS = 15;
// Toutes les questions du quiz sont du même thème.
const THEME_ID = 'theme-1';
const THEME_NAME = 'Culture générale';

type Letter = 'A' | 'B' | 'C' | 'D';

// Une réponse de QCM : la lettre choisie et le temps pris, dans l'ordre où le hub les reçoit (du plus rapide au plus lent).
interface Answer {
  order: number;
  letter: Letter;
  timeMs: number;
}

interface McqQuestion {
  type: 'MCQ';
  title: string;
  choices: string[];
  correct: Letter;
  answers: Answer[];
}

// Un buzz sur une SPEED : qui a buzzé, à quel temps du chrono (les suspensions ne comptent pas), et si le maître valide ou invalide sa réponse.
interface Buzz {
  order: number;
  timeMs: number;
  valid: boolean;
}

interface SpeedQuestion {
  type: 'SPEED';
  title: string;
  answer: string;
  buzzes: Buzz[];
}

type Question = McqQuestion | SpeedQuestion;

// Les dix questions de `scripts/seed-first-quiz.ps1`, dans l'ordre de la partie, avec ce que les trois joueurs en font.
// Une question que Zoé laisse sans réponse (la deuxième) ne se corrige qu'à la fin du temps : `timer_end`.
// Sur la sixième, Zoé buzze la première et se trompe ; sur la neuvième, personne ne buzze.
const QUIZ: Question[] = [
  {
    type: 'MCQ', title: 'Quelle est la capitale de la France ?', choices: ['Paris', 'Lyon', 'Marseille', 'Bordeaux'], correct: 'A',
    answers: [{ order: 1, letter: 'A', timeMs: 3200 }, { order: 2, letter: 'B', timeMs: 4100 }, { order: 3, letter: 'A', timeMs: 5000 }],
  },
  {
    type: 'MCQ', title: 'Combien de jours compte une semaine ?', choices: ['5', '6', '7', '8'], correct: 'C',
    answers: [{ order: 1, letter: 'C', timeMs: 2500 }, { order: 2, letter: 'D', timeMs: 6000 }],
  },
  {
    type: 'SPEED', title: 'Quel animal pousse son cocorico au lever du jour ?', answer: 'Le coq',
    buzzes: [{ order: 2, timeMs: 3200, valid: true }],
  },
  {
    type: 'MCQ', title: 'Quel animal est surnommé le roi de la jungle ?', choices: ['Lion', 'Tigre', 'Ours', 'Loup'], correct: 'A',
    answers: [{ order: 1, letter: 'A', timeMs: 2000 }, { order: 2, letter: 'A', timeMs: 3000 }, { order: 3, letter: 'C', timeMs: 4000 }],
  },
  {
    type: 'MCQ', title: 'Combien y a-t-il de mois dans une année ?', choices: ['10', '11', '12', '13'], correct: 'C',
    answers: [{ order: 2, letter: 'C', timeMs: 2000 }, { order: 3, letter: 'C', timeMs: 2500 }, { order: 1, letter: 'B', timeMs: 3000 }],
  },
  {
    type: 'SPEED', title: 'Quel instrument possède des touches noires et blanches ?', answer: 'Le piano',
    buzzes: [{ order: 3, timeMs: 4000, valid: false }, { order: 2, timeMs: 5000, valid: true }],
  },
  {
    type: 'MCQ', title: 'Quelle planète est la plus proche du Soleil ?', choices: ['Mercure', 'Vénus', 'Mars', 'Jupiter'], correct: 'A',
    answers: [{ order: 1, letter: 'A', timeMs: 1800 }, { order: 2, letter: 'A', timeMs: 2200 }, { order: 3, letter: 'B', timeMs: 2600 }],
  },
  {
    type: 'MCQ', title: 'Quel est le plus grand océan du monde ?', choices: ['Atlantique', 'Pacifique', 'Indien', 'Arctique'], correct: 'B',
    answers: [{ order: 1, letter: 'B', timeMs: 2000 }, { order: 2, letter: 'C', timeMs: 3000 }, { order: 3, letter: 'B', timeMs: 3500 }],
  },
  {
    type: 'SPEED', title: 'Quel est le plus grand animal terrestre du monde ?', answer: 'L\'éléphant',
    buzzes: [],
  },
  {
    type: 'MCQ', title: 'Dans quel pays se trouve la tour de Pise ?', choices: ['Italie', 'Espagne', 'Grèce', 'Portugal'], correct: 'A',
    answers: [{ order: 1, letter: 'A', timeMs: 1500 }, { order: 2, letter: 'B', timeMs: 2500 }, { order: 3, letter: 'A', timeMs: 3000 }],
  },
];

// Ce que le hub tient à jour : le score et le temps cumulés de chaque joueur, et le classement qui en découle (par score, puis par temps ; rang = 1 + le nombre de meilleurs).
class Scoreboard {
  private readonly rows = SEATS.map(({ order, name }) => ({ order, name, score: 0, totalTimeMs: 0 }));

  award(order: number, points: number, timeMs: number): void {
    const row = this.rows.find(candidate => candidate.order === order);
    if (row === undefined) throw new Error(`No participant ${order}`);
    row.score += points;
    row.totalTimeMs += timeMs;
  }

  scoreOf(order: number): number {
    return this.rows.find(candidate => candidate.order === order)?.score ?? 0;
  }

  ranking() {
    const better = (a: { score: number; totalTimeMs: number }, b: { score: number; totalTimeMs: number }) =>
      a.score > b.score || (a.score === b.score && a.totalTimeMs < b.totalTimeMs);
    return this.rows
      .map(row => ({
        rank: 1 + this.rows.filter(other => better(other, row)).length,
        participant_name: row.name,
        cumulative_score: row.score,
        total_time_ms: row.totalTimeMs,
      }))
      .sort((a, b) => a.rank - b.rank);
  }
}

describe('a whole game on the wired application', () => {
  guardAgainstUnhandledErrors({ simulatedTime: false });

  let fixture: ComponentFixture<App>;
  let socket: FakeSocket;
  let httpMock: HttpTestingController;
  let scoreboard: Scoreboard;

  beforeEach(() => {
    FakeSocket.instances = [];
    scoreboard = new Scoreboard();
    // Les icônes ne sont pas ce qu'on prouve ici. Surtout, `toast-container.spec` remplace celles du toast par `stubIconIn` : ce remplacement ne prend plus,
    // dans le même processus, si un test a déjà rendu le vrai `Toast` (constaté : 4 échecs de toast-container.spec).
    stubIconIn(Toast);
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        { provide: WEB_SOCKET_CONSTRUCTOR, useValue: FakeSocket },
        // Ni chrono ni toast ne passent par un vrai délai : aucune seconde ne s'écoule pendant la partie.
        { provide: MONOTONIC_CLOCK, useValue: { now: () => 0 } },
        { provide: TIMER, useValue: { schedule: () => () => undefined } },
      ],
    });
  });

  // --- l'écran, tel que le maître de jeu le lit

  const page = () => fixture.nativeElement as HTMLElement;
  const find = (testId: string) => page().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent?.trim();
  const texts = (testId: string) =>
    Array.from(page().querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());
  const toasts = () => Array.from(page().querySelectorAll('app-toast')).map(toast => toast.textContent?.trim());
  const control = (testId: string) => {
    const element = find(testId);
    if (!(element instanceof HTMLButtonElement || element instanceof HTMLInputElement || element instanceof HTMLSelectElement)) {
      throw new Error(`No control "${testId}" on the screen`);
    }
    return element;
  };
  // Un dialogue vit dans la couche de superposition de `document`, hors de l'application.
  const inDialog = (selector: string) => document.querySelector<HTMLElement>(`.cdk-overlay-container ${selector}`);
  const dialogText = (selector: string) => inDialog(selector)?.textContent?.trim();
  const url = () => TestBed.inject(Router).url;

  // `fixture.whenStable()` rend la main avant la fin de la navigation que déclenche la réponse du hub (constaté : l'écran restait sur /games/new).
  // Une macro-tâche laisse s'achever promesses et navigations, puis on rafraîchit l'écran.
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  };
  const open = async (address: string) => {
    await TestBed.inject(Router).navigateByUrl(address);
    await settle();
  };
  const click = async (testId: string) => {
    control(testId).click();
    await settle();
  };
  const clickInDialog = async (testId: string) => {
    inDialog(`[data-testid="${testId}"]`)?.click();
    await settle();
  };
  const type = async (testId: string, index: number, value: string) => {
    const input = page().querySelectorAll<HTMLInputElement>(`[data-testid="${testId}"]`)[index];
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };

  const sentCommands = () => socket.sent.map(message => JSON.parse(message).type as string);
  const commandsTally = () =>
    sentCommands().reduce<Record<string, number>>((tally, type) => ({ ...tally, [type]: (tally[type] ?? 0) + 1 }), {});
  // Un clic sur un bouton de commande envoie exactement un message au hub : le simulateur ne répond que si la bonne commande est partie.
  const pressing = async (testId: string, command: string) => {
    const before = sentCommands().length;
    await click(testId);
    expect(sentCommands().slice(before)).toEqual([command]);
  };

  // --- le hub simulé : ses messages sont ceux de `ws-route.ts`, un par un

  const hubSends = async (...messages: Record<string, unknown>[]) => {
    messages.forEach(message => socket.simulateMessage(JSON.stringify(message)));
    await settle();
  };
  const hubAnswers = async (path: string, body: object) => {
    httpMock.expectOne(path).flush(body);
    await settle();
  };
  // La sidebar relit les totaux du contenu à chaque fin de navigation, le dashboard celui des questions à son ouverture : ce n'est pas ce qu'on prouve ici.
  // Une relecture abandonnée par la suivante reste dans la liste du contrôleur, sans réponse possible.
  const hubAnswersTheTotals = async () => {
    for (const path of ['/api/v1/themes?limit=1', '/api/v1/questions?limit=1', '/api/v1/quizzes?page=1&limit=1', '/api/v1/sounds?limit=1']) {
      httpMock.match(path).filter(request => !request.cancelled)
        .forEach(request => request.flush({ data: [], page: 1, limit: 1, total: 10, total_pages: 10 }));
    }
    await settle();
  };

  // --- de l'ouverture de l'application au démarrage de la partie

  // L'admin s'authentifie (le hub répond à `request_game_state` par la liste des buzzers connectés, vide : aucun n'est encore là).
  const openApplication = async () => {
    socket = await startAndOpenSocket();
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
    await hubSends(
      { type: 'auth_success', username: 'admin', role: 'admin', expires_in: 3600 },
      { type: 'game_state_sync', connected_buzzers: [] },
    );
  };

  const createTheGame = async () => {
    await open('/games/new');
    // La barre du haut demande sa version au hub en s'ouvrant (CA-25), avec le Bearer de la session, que le hub ignore sur cette route.
    const health = httpMock.expectOne('/api/v1/health');
    expect(health.request.headers.get('Authorization')).toMatch(/^Bearer /);
    health.flush({ status: 'ok', uptime_seconds: 1, version: '1.0.0', timestamp: '2026-12-03T10:00:00.000Z' });
    await settle();
    expect(text('hub-version')).toBe('· hub v1.0.0');
    await hubAnswers('/api/v1/quizzes?limit=100', {
      data: [{ id: QUIZ_ID, name: 'Quiz en famille', question_summary: { total: 10 } }],
      page: 1, limit: 100, total: 1, total_pages: 1,
    });
    const select = control('quiz-select') as HTMLSelectElement;
    select.value = QUIZ_ID;
    select.dispatchEvent(new Event('change'));
    await click('add-participant');
    await click('add-participant');
    for (const [index, { name }] of SEATS.entries()) await type('participant-input', index, name);
    await click('create-game');
    const created = httpMock.expectOne('/api/v1/games');
    created.flush(
      { id: 'game-1', quiz_id: QUIZ_ID, status: 'PENDING', participants: SEATS.map(({ order, name }) => ({ order, name })) },
      { status: 201, statusText: 'Created' },
    );
    await settle();
    // Le lobby lit le quiz à son montage et en fait son titre.
    await hubAnswers(`/api/v1/quizzes/${QUIZ_ID}`, { id: QUIZ_ID, name: 'Quiz en famille', question_ids: QUESTION_IDS });
    expect(text('lobby-title')).toBe('Quiz en famille');
    return created.request;
  };

  const connectTheBuzzers = () =>
    hubSends(...SEATS.map(({ buzzer }) => ({ type: 'buzzer_connected', username: buzzer })));

  // « Démarrer » dans le lobby : la réponse du hub donne son buzzer à chaque participant, puis l'écran de pilotage lit à son tour le quiz.
  const startFromTheLobby = async () => {
    await click('start-game');
    await hubAnswers('/api/v1/games/game-1/start', {
      id: 'game-1', quiz_id: QUIZ_ID, status: 'OPEN',
      participants: SEATS.map(({ order, name, buzzer }) => ({ order, name, buzzer_username: buzzer })),
    });
    // Le lobby mène au pilotage quand l'état dit la partie démarrée (US-ANG-007 CA-24) : un tour de plus que la réponse, pour la navigation.
    await settle();
    await hubAnswers(`/api/v1/quizzes/${QUIZ_ID}`, { id: QUIZ_ID, name: 'Quiz en famille', question_ids: QUESTION_IDS });
    // Le panneau de sons lit les jingles une fois, à son montage (US-ANG-005 CA-15).
    await hubAnswers('/api/v1/sounds?limit=100', { data: [], page: 1, limit: 100, total: 0, total_pages: 0 });
  };

  // --- une question de QCM, du titre à la correction

  const answerTheQuestion = async (question: McqQuestion) => {
    for (const [position, { order, letter, timeMs }] of question.answers.entries()) {
      await hubSends(playerAnswered({ participant_order: order, participant_name: SEATS[order - 1].name, answer: letter, time_ms: timeMs }));
      expect(text('answer-count')).toBe(`${position + 1} / ${SEATS.length} ont voté`);
      expect(control('correct').disabled).toBe(true);
    }
    const everyoneAnswered = question.answers.length === SEATS.length;
    await hubSends(everyoneAnswered ? { type: 'all_answered' } : { type: 'timer_end' });
    expect(control('correct').disabled).toBe(false);
    // Seul `timer_end` fige le chrono à 0 (CA-15) ; après `all_answered` le CDC ne dit rien du chrono (CA-14).
    if (!everyoneAnswered) expect(text('chrono')).toBe('0s');
  };

  // Le hub corrige : il crédite d'abord chaque joueur (points et temps), puis envoie la correction et le classement qui en découle.
  const hubCorrection = (question: McqQuestion) => {
    const results = SEATS.map(({ order, name }) => {
      const given = question.answers.find(answer => answer.order === order);
      const correct = given?.letter === question.correct;
      const timeMs = given?.timeMs ?? MCQ_TIME_LIMIT * 1000;
      scoreboard.award(order, correct ? MCQ_POINTS : 0, timeMs);
      return { participant_order: order, participant_name: name, answer: given?.letter ?? null, time_ms: timeMs, correct, points_earned: correct ? MCQ_POINTS : 0 };
    });
    return questionResultSummary({
      correct_answer: question.correct,
      results: results.map(result => ({ ...result, cumulative_score: scoreboard.scoreOf(result.participant_order) })),
      ranking: scoreboard.ranking(),
    });
  };

  // Le pilotage lit la question en jeu, puis son thème, pour l'en-tête (CA-53).
  const hubAnswersTheQuestionAndItsTheme = async (index: number, question: { type: 'MCQ' | 'SPEED'; correct_answer: string; points: number }) => {
    await hubAnswers(`/api/v1/questions/${QUESTION_IDS[index]}`, { id: QUESTION_IDS[index], theme_id: THEME_ID, ...question });
    await hubAnswers(`/api/v1/themes/${THEME_ID}`, { id: THEME_ID, name: THEME_NAME, created_at: '2026-10-14T12:00:00.000Z', last_updated_at: null });
  };

  // Entre deux questions, le pilotage lit la question à venir pour en proposer l'image et le son (CA-86) : celles de ce quiz n'en ont pas.
  const launchQuestion = async (index: number) => {
    await hubAnswers(`/api/v1/questions/${QUESTION_IDS[index]}`, { id: QUESTION_IDS[index], theme_id: THEME_ID, image_path: null, audio_path: null });
    expect([find('announce-image'), find('announce-sound')]).toEqual([null, null]);
    await pressing('trigger-title', 'trigger_title');
  };

  const playMcq = async (index: number, question: McqQuestion) => {
    await launchQuestion(index);
    await hubSends(questionTitle({ question_index: index, title: question.title, time_limit: MCQ_TIME_LIMIT }));
    await hubAnswersTheQuestionAndItsTheme(index, { type: 'MCQ', correct_answer: question.correct, points: MCQ_POINTS });
    expect(text('question-title')).toBe(question.title);
    expect(text('question-progress')).toBe(`Question ${index + 1} / ${QUESTION_IDS.length}`);
    expect([text('type-tag'), text('theme-tag'), text('points')]).toEqual(['MCQ', THEME_NAME, `+${MCQ_POINTS}`]);
    expect(texts('choice')).toEqual([]);

    await pressing('show-choices', 'trigger_choices');
    await hubSends(questionChoices({ question_index: index, choices: question.choices, time_limit: MCQ_TIME_LIMIT }));
    expect(texts('choice-text')).toEqual(question.choices);
    expect(text('answer-count')).toBe(`0 / ${SEATS.length} ont voté`);
    expect(control('correct').disabled).toBe(true);
    await answerTheQuestion(question);

    await pressing('correct', 'trigger_correction');
    await hubSends(hubCorrection(question));
    const states = Array.from(page().querySelectorAll('[data-testid="choice"]')).map(choice => choice.getAttribute('data-state'));
    expect(states).toEqual(['A', 'B', 'C', 'D'].map(letter => (letter === question.correct ? 'correct' : 'wrong')));
    // Qui a voté quoi se lit sur la table (CA-78).
    // « juste » au singulier sous 2 (CA-77) ; « faux » et « sans vote » sont invariables.
    const right = question.answers.filter(({ letter }) => letter === question.correct).length;
    expect(texts('table-meta')).toEqual([`${right} ${right < 2 ? 'juste' : 'justes'} · ${question.answers.length - right} faux · ${SEATS.length - question.answers.length} sans vote`]);
  };

  // --- une question SPEED, du buzz à la décision

  const nameOf = (order: number) => SEATS[order - 1].name;
  const buzzerRow = (buzz: Buzz, status: 'winner' | 'invalidated') => ({
    participant_order: buzz.order,
    participant_name: nameOf(buzz.order),
    status,
    time_ms: status === 'winner' ? buzz.timeMs : SPEED_TIME_LIMIT * 1000,
    points_earned: status === 'winner' ? SPEED_POINTS : 0,
    cumulative_score: scoreboard.scoreOf(buzz.order),
  });

  // Tant que personne ne tient la question, chacun est prêt à buzzer, sauf ceux que le maître a invalidés (CA-79, décision #310, point 4).
  const isInvalidated = (invalidated: Buzz[], order: number) => invalidated.some(buzz => buzz.order === order);
  const statusesWhileOpen = (invalidated: Buzz[]) =>
    SEATS.map(({ order }) => (isInvalidated(invalidated, order) ? 'Invalidé' : 'Prêt'));

  const openSpeed = async (index: number, question: SpeedQuestion) => {
    await launchQuestion(index);
    await hubSends(questionOpen({ question_index: index, title: question.title, time_limit: SPEED_TIME_LIMIT }));
    await hubAnswersTheQuestionAndItsTheme(index, { type: 'SPEED', correct_answer: question.answer, points: SPEED_POINTS });
    expect(text('question-title')).toBe(question.title);
    expect(text('question-progress')).toBe(`Question ${index + 1} / ${QUESTION_IDS.length}`);
    expect([text('type-tag'), text('theme-tag'), text('points')]).toEqual(['SPEED', THEME_NAME, `+${SPEED_POINTS}`]);
    expect(text('expected-answer')).toBe(question.answer);
    expect(text('chrono')).toBe(`${SPEED_TIME_LIMIT}s`);
    expect(texts('seat-status')).toEqual(statusesWhileOpen([]));
    expect(find('current-buzzer')).toBeNull();
    expect(find('validate')).toBeNull();
    expect(find('invalidate')).toBeNull();
  };

  // Un buzzer tient la question : le chrono se fige, le maître peut décider.
  const holdTheQuestion = async (buzz: Buzz, invalidated: Buzz[]) => {
    await hubSends(buzzLocked({ buzzer_username: SEATS[buzz.order - 1].buzzer, participant_order: buzz.order, participant_name: nameOf(buzz.order) }));
    expect(text('current-buzzer')).toBe(nameOf(buzz.order));
    // Le buzzeur est mis en avant à sa place, sans ligne d'état ; les autres sont bloqués, ou invalidés (CA-79).
    expect(texts('seat-flag')).toEqual(['A buzzé']);
    expect(text('seat-score')).toContain(`Score ${scoreboard.scoreOf(buzz.order)} pts`);
    expect(texts('seat-status')).toEqual(SEATS.filter(({ order }) => order !== buzz.order).map(({ order }) => (isInvalidated(invalidated, order) ? 'Invalidé' : 'Bloqué')));
    expect(control('validate').disabled).toBe(false);
    expect(control('invalidate').disabled).toBe(false);
  };

  // Le hub rouvre la question pour les autres, avec le temps qu'il restait au buzz (arrondi au supérieur).
  const invalidate = async (buzz: Buzz, invalidated: Buzz[]) => {
    const remainingSeconds = Math.ceil((SPEED_TIME_LIMIT * 1000 - buzz.timeMs) / 1000);
    await pressing('invalidate', 'invalidate_answer');
    await hubSends(buzzUnlocked({ remaining_seconds: remainingSeconds }));
    expect(find('current-buzzer')).toBeNull();
    expect(texts('seat-status')).toEqual(statusesWhileOpen([...invalidated, buzz]));
    expect(text('chrono')).toBe(`${remainingSeconds}s`);
    expect(find('validate')).toBeNull();
  };

  // Seul le gagnant marque et compte son temps ; un invalidé n'entre dans aucun cumul.
  const validate = async (buzz: Buzz, invalidated: Buzz[]) => {
    await pressing('validate', 'validate_answer');
    scoreboard.award(buzz.order, SPEED_POINTS, buzz.timeMs);
    await hubSends(speedResultSummary({
      winner: { participant_order: buzz.order, participant_name: nameOf(buzz.order), time_ms: buzz.timeMs, points_earned: SPEED_POINTS, cumulative_score: scoreboard.scoreOf(buzz.order) },
      buzzers: [...invalidated.map(invalid => buzzerRow(invalid, 'invalidated')), buzzerRow(buzz, 'winner')],
      ranking: scoreboard.ranking(),
    }));
    expect(text('winner')).toBe(nameOf(buzz.order));
    expect(text('winner-points')).toBe(`+${SPEED_POINTS} pts`);
  };

  // Personne n'a buzzé : le chrono du hub s'arrête, puis les résultats arrivent sans gagnant.
  const expire = async () => {
    await hubSends({ type: 'timer_end' });
    expect(text('chrono')).toBe('0s');
    await hubSends(speedResultSummary({ winner: null, buzzers: [], ranking: scoreboard.ranking() }));
    expect(text('winner')).toBe('Aucun gagnant');
    expect(find('winner-points')).toBeNull();
  };

  const playSpeed = async (index: number, question: SpeedQuestion) => {
    await openSpeed(index, question);
    const invalidated: Buzz[] = [];
    for (const buzz of question.buzzes) {
      await holdTheQuestion(buzz, invalidated);
      if (!buzz.valid) {
        await invalidate(buzz, invalidated);
        invalidated.push(buzz);
      } else {
        await validate(buzz, invalidated);
      }
    }
    if (question.buzzes.length === 0) await expire();
  };

  // Après chaque correction, le classement de droite est celui du hub : ordre, rangs et scores cumulés (US-ANG-008 CA-83, CA-84).
  const playQuestion = async (index: number, question: Question) => {
    await (question.type === 'MCQ' ? playMcq(index, question) : playSpeed(index, question));
    const ranking = scoreboard.ranking();
    expect(texts('ranking-name')).toEqual(ranking.map(({ participant_name }) => participant_name));
    expect(texts('ranking-rank')).toEqual(ranking.map(({ rank }) => `${rank}`));
    expect(texts('ranking-score')).toEqual(ranking.map(({ cumulative_score }) => `${cumulative_score} pts`));
    expect(text('ranking-meta')).toBe(`après la question ${index + 1}`);
  };

  // « Question suivante » ne reçoit aucune réponse du hub : la partie rouvre d'elle-même sur « Déclencher la question ».
  // Après la dernière question, le hub répond par `game_completed` : l'écran d'entre-deux n'est pas épinglé.
  const goToTheNextQuestion = async (isLast: boolean) => {
    await pressing('next-question', 'trigger_next_question');
    if (isLast) return;
    expect(text('trigger-title')).toBe('Déclencher la question');
    expect(find('question-title')).toBeNull();
  };

  it('plays the ten questions of the quiz from the lobby to the final ranking', async () => {
    await openApplication();

    const creation = await createTheGame();

    expect(creation.method).toBe('POST');
    expect(creation.headers.get('Authorization')).toBe('Bearer fake-jwt');
    expect(creation.body).toEqual({ quiz_id: QUIZ_ID, participants: ['Léa', 'Tom', 'Zoé'] });
    expect(url()).toBe('/pilot/lobby');
    expect(texts('participant-name')).toEqual(['Léa', 'Tom', 'Zoé']);
    expect(text('readiness-subtitle')).toBe('0 buzzer connecté sur 3 attendus');

    await connectTheBuzzers();
    expect(text('readiness-subtitle')).toBe('3 buzzers connectés sur 3 attendus');
    expect(texts('participant-buzzer')).toEqual(['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03']);

    await startFromTheLobby();

    expect(url()).toBe('/pilot/play');
    expect(texts('seat-name')).toEqual(['Léa', 'Tom', 'Zoé']);
    expect(text('trigger-title')).toBe('Lancer la première question');
    expect(text('quiz-name')).toBe('Quiz en famille');
    expect(text('quiz-question-count')).toBe('10 questions');
    expect(find('question-progress')).toBeNull();

    for (const [index, question] of QUIZ.entries()) {
      await playQuestion(index, question);
      await goToTheNextQuestion(index === QUIZ.length - 1);
    }

    // Après la dernière question, « Question suivante » appelle la fin de la partie : le hub envoie le classement final.
    await hubSends(gameCompleted({ ranking: scoreboard.ranking() }));

    expect(url()).toBe('/pilot/results');
    expect(find('abandon-game')).toBeNull();
    expect(text('page-title')).toBe('Résultats finaux');
    expect(texts('podium-medal')).toEqual(['Or', 'Argent', 'Bronze']);
    expect(texts('podium-name')).toEqual(['Léa', 'Tom', 'Zoé']);
    expect(texts('podium-score')).toEqual(['60 pts', '60 pts', '40 pts']);
    expect(texts('podium-time')).toEqual(['16,0 s', '31,0 s', '40,6 s']);
    expect(texts('ranking-rank')).toEqual(['1', '2', '3']);
    expect(texts('ranking-name')).toEqual(['Léa', 'Tom', 'Zoé']);
    expect(texts('ranking-score')).toEqual(['60 pts', '60 pts', '40 pts']);
    expect(texts('ranking-time')).toEqual(['16,0 s', '31,0 s', '40,6 s']);
    expect(text('new-game')).toBe('Nouvelle partie');
    expect(commandsTally()).toEqual({
      auth: 1, request_game_state: 1, trigger_title: 10, trigger_choices: 7, trigger_correction: 7,
      validate_answer: 2, invalidate_answer: 1, trigger_next_question: 10,
    });
    await hubAnswersTheTotals();
    httpMock.verify();
  });

  it('abandons the game in the middle of a question and goes back to the dashboard', async () => {
    await openApplication();
    await createTheGame();
    await connectTheBuzzers();
    await startFromTheLobby();
    await launchQuestion(0);
    const first = QUIZ[0] as McqQuestion;
    await hubSends(questionTitle({ question_index: 0, title: first.title, time_limit: MCQ_TIME_LIMIT }));
    await hubAnswersTheQuestionAndItsTheme(0, { type: 'MCQ', correct_answer: first.correct, points: MCQ_POINTS });
    await pressing('show-choices', 'trigger_choices');
    await hubSends(questionChoices({ question_index: 0, choices: first.choices, time_limit: MCQ_TIME_LIMIT }));
    expect(text('chrono')).toBe('20s');

    await click('abandon-game');

    expect(dialogText('.dialog-title')).toBe('Abandonner la partie en cours ?');
    expect(dialogText('[data-testid="message"]')).toBe('La partie et ses scores seront supprimés.');
    expect(dialogText('[data-testid="confirm"]')).toBe('Abandonner');
    expect(dialogText('[data-testid="cancel"]')).toBe('Poursuivre la partie');
    httpMock.expectNone('/api/v1/games/game-1');

    await clickInDialog('confirm');
    const deletion = httpMock.expectOne('/api/v1/games/game-1');
    expect(deletion.request.method).toBe('DELETE');
    expect(url()).toBe('/pilot/play');
    deletion.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    await hubAnswersTheTotals();
    await hubAnswers('/api/v1/games?page=1&limit=4', { data: [], page: 1, limit: 4, total: 0, total_pages: 0 });

    expect(url()).toBe('/dashboard');
    expect(toasts()).toEqual(['Partie annulée']);
    expect(find('active-game-banner')).toBeNull();
    expect(text('buzzers-metric-value')).toBe('3');
    expect(find('question-title')).toBeNull();
    await hubAnswersTheTotals();
    httpMock.verify();
  });
});
