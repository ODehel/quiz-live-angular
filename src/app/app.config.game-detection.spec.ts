import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { NEVER } from 'rxjs';
import { appConfig } from './app.config';
import { GAMES_URL, guardAgainstUnhandledErrors, startApplication } from './app.config.test-helpers';
import { ErrorService } from './core/error/error.service';
import { GameStateService } from './core/game-state/game-state.service';
import { WEB_SOCKET_CONSTRUCTOR } from './core/websocket/websocket.providers';
import { FakeSocket } from './core/websocket/websocket.test-helpers';

// L'état de `GameStateService` avant toute partie : celui d'un service que rien n'a touché.
const initialState = () => new GameStateService({ messages$: NEVER, send: () => {} }).state();

const game = (status: string) => ({
  id: 'game-1',
  quiz_id: 'quiz-1',
  status,
  created_at: '2026-12-04T10:00:00.000Z',
  last_updated_at: null,
  participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }],
});

const page = (...data: unknown[]) => ({ data, page: 1, limit: 1, total: data.length, total_pages: data.length });

describe('appConfig game detection at startup', () => {
  guardAgainstUnhandledErrors({ simulatedTime: false });

  let initStatus: ApplicationInitStatus;
  let httpMock: HttpTestingController;

  const start = () => {
    ({ initStatus, httpMock } = startApplication());
  };
  const answerToken = () => httpMock.expectOne('/api/v1/token')
    .flush({ token: 'fake-jwt', expiresIn: 3600, tokenType: 'Bearer' });
  // La demande part après la réponse du token, au prochain tour de la file de micro-tâches.
  const latestGameRequest = () => vi.waitFor(() => httpMock.expectOne(GAMES_URL));

  beforeEach(() => {
    FakeSocket.instances = [];
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        { provide: WEB_SOCKET_CONSTRUCTOR, useValue: FakeSocket },
      ],
    });
  });

  it('asks the hub for the latest game, one to a page, with the session token', async () => {
    start();
    expect(httpMock.match(GAMES_URL)).toEqual([]);

    answerToken();
    const request = await latestGameRequest();

    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('limit')).toBe('1');
    expect(request.request.headers.get('Authorization')).toBe('Bearer fake-jwt');
  });

  it('holds the application start until the hub has answered about the latest game', async () => {
    start();
    answerToken();
    const request = await latestGameRequest();

    expect(initStatus.done).toBe(false);
    request.flush(page());
    await initStatus.donePromise;
    expect(initStatus.done).toBe(true);
  });

  it('gives the game state the pending game before the application has started, so before any guard', async () => {
    start();
    answerToken();
    (await latestGameRequest()).flush(page(game('PENDING')));
    await initStatus.donePromise;

    expect(TestBed.inject(GameStateService).state()).toMatchObject({
      gameId: 'game-1',
      quizId: 'quiz-1',
      status: 'PENDING',
      participants: [
        { order: 1, name: 'Léa', cumulative_score: 0 },
        { order: 2, name: 'Tom', cumulative_score: 0 },
      ],
    });
  });

  it('lets the first navigation reach the lobby of the pending game, the guard of the lobby finding the game in progress', async () => {
    start();
    answerToken();
    (await latestGameRequest()).flush(page(game('PENDING')));
    await initStatus.donePromise;

    await TestBed.inject(Router).navigateByUrl('/pilot/lobby');

    expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
  });

  it('sends the first navigation to the lobby back to the dashboard when the latest game is not pending, the hub saying that no game is in progress', async () => {
    start();
    answerToken();
    (await latestGameRequest()).flush(page(game('COMPLETED')));
    await initStatus.donePromise;
    FakeSocket.instances[0].simulateMessage(JSON.stringify({ type: 'game_state_sync', connected_buzzers: [] }));

    await TestBed.inject(Router).navigateByUrl('/pilot/lobby');

    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });

  it.each(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED', 'COMPLETED', 'IN_ERROR'])(
    'leaves the game state initial when the latest game is %s: the sync of the hub, not the list, finds a game in progress (decision #346)',
    async status => {
      start();
      answerToken();
      (await latestGameRequest()).flush(page(game(status)));
      await initStatus.donePromise;

      expect(TestBed.inject(GameStateService).state()).toEqual(initialState());
    },
  );

  it('leaves the game state initial when the hub has no game', async () => {
    start();
    answerToken();
    (await latestGameRequest()).flush(page());
    await initStatus.donePromise;

    expect(TestBed.inject(GameStateService).state()).toEqual(initialState());
  });

  it('does not ask for the latest game when the session is not ready', async () => {
    start();
    httpMock.expectOne('/api/v1/token').flush(null, { status: 401, statusText: 'Unauthorized' });
    await initStatus.donePromise;

    httpMock.expectNone(GAMES_URL);
  });

  describe('when the read of the latest game fails', () => {
    it.each([
      ['the hub refuses it', (request: TestRequest) => request.flush(null, { status: 500, statusText: 'Internal Server Error' })],
      ['the network drops it', (request: TestRequest) => request.error(new ProgressEvent('error'))],
    ])('lets the application start with the initial game state and no error when %s', async (_reason, fail) => {
      start();
      answerToken();
      fail(await latestGameRequest());
      await initStatus.donePromise;

      expect(initStatus.done).toBe(true);
      expect(TestBed.inject(GameStateService).state()).toEqual(initialState());
      expect(TestBed.inject(ErrorService).currentError()).toBeNull();
      expect(FakeSocket.instances.length).toBe(1);
    });
  });

  describe('when the hub never answers about the latest game', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const startUntilLatestGameIsAsked = async () => {
      start();
      answerToken();
      await vi.advanceTimersByTimeAsync(0);
      httpMock.expectOne(GAMES_URL);
    };

    it('keeps waiting for it up to the 10 seconds given', async () => {
      await startUntilLatestGameIsAsked();

      await vi.advanceTimersByTimeAsync(9_999);

      expect(initStatus.done).toBe(false);
    });

    it('lets the application start with the initial game state and no error once the 10 seconds have elapsed', async () => {
      await startUntilLatestGameIsAsked();

      await vi.advanceTimersByTimeAsync(10_000);

      expect(initStatus.done).toBe(true);
      expect(TestBed.inject(GameStateService).state()).toEqual(initialState());
      expect(TestBed.inject(ErrorService).currentError()).toBeNull();
    });
  });
});
