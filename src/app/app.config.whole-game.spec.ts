import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { App } from './app';
import { appConfig } from './app.config';
import { guardAgainstUnhandledErrors, startAndOpenSocket } from './app.config.test-helpers';
import { MONOTONIC_CLOCK } from './core/clock/monotonic-clock';
import { ConfirmDialogComponent } from './core/confirmation/confirm-dialog';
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

describe('a whole game on the wired application', () => {
  guardAgainstUnhandledErrors({ simulatedTime: false });

  let fixture: ComponentFixture<App>;
  let socket: FakeSocket;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    FakeSocket.instances = [];
    // Les icônes ne sont pas ce qu'on prouve ici. Surtout, `toast-container.spec` remplace celles du toast par `stubIconIn` : ce remplacement ne prend plus,
    // dans le même processus, si l'application a déjà rendu le vrai `Toast` (constaté : 4 échecs de toast-container.spec). Le dialogue (`confirm-dialog.spec`)
    // est stubbé par prudence, même mécanisme : l'échec n'a pas été observé.
    stubIconIn(Toast);
    stubIconIn(ConfirmDialogComponent);
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        { provide: WEB_SOCKET_CONSTRUCTOR, useValue: FakeSocket },
        // Ni chrono ni toast ne passent par un vrai délai : aucune seconde ne s'écoule pendant la partie.
        { provide: MONOTONIC_CLOCK, useValue: { now: () => 0 } },
        { provide: TIMER, useValue: { schedule: () => {} } },
      ],
    });
  });

  // --- l'écran, tel que le maître de jeu le lit

  const page = () => fixture.nativeElement as HTMLElement;
  const find = (testId: string) => page().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent?.trim();
  const texts = (testId: string) =>
    Array.from(page().querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());
  const control = (testId: string) => {
    const element = find(testId);
    if (!(element instanceof HTMLButtonElement || element instanceof HTMLInputElement || element instanceof HTMLSelectElement)) {
      throw new Error(`No control "${testId}" on the screen`);
    }
    return element;
  };
  const url = () => TestBed.inject(Router).url;

  // Les requêtes HTTP en attente sont des tâches en cours pour Angular : on laisse passer les micro-tâches plutôt qu'attendre la stabilité.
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
  const type = async (testId: string, index: number, value: string) => {
    const input = page().querySelectorAll<HTMLInputElement>(`[data-testid="${testId}"]`)[index];
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };

  // --- le hub simulé : ses messages sont ceux de `ws-route.ts`, un par un

  const hubSends = async (...messages: Record<string, unknown>[]) => {
    messages.forEach(message => socket.simulateMessage(JSON.stringify(message)));
    await settle();
  };
  const hubAnswers = async (path: string, body: object, status = 200) => {
    const request = httpMock.expectOne(path);
    request.flush(body, { status, statusText: 'OK' });
    await settle();
    return request.request;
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
    return created.request;
  };

  const connectTheBuzzers = () =>
    hubSends(...SEATS.map(({ buzzer }) => ({ type: 'buzzer_connected', username: buzzer })));

  // « Démarrer » dans le lobby : la réponse du hub donne son buzzer à chaque participant, puis l'écran de pilotage lit le quiz.
  const startFromTheLobby = async () => {
    await click('start-game');
    await hubAnswers('/api/v1/games/game-1/start', {
      id: 'game-1', quiz_id: QUIZ_ID, status: 'OPEN',
      participants: SEATS.map(({ order, name, buzzer }) => ({ order, name, buzzer_username: buzzer })),
    });
    await hubAnswers(`/api/v1/quizzes/${QUIZ_ID}`, { id: QUIZ_ID, name: 'Quiz en famille', question_ids: QUESTION_IDS });
  };

  it('creates the game, gathers the buzzers in the lobby and starts it', async () => {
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
    expect(texts('player-name')).toEqual(['Léa', 'Tom', 'Zoé']);
    expect(text('trigger-title')).toBe('Déclencher la question');
    expect(find('progress')).toBeNull();
    httpMock.verify();
  });
});
