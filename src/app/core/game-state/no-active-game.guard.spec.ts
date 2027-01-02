import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { WebSocketService } from '../websocket/websocket.service';
import { GameStateService, GameStatus } from './game-state.service';
import { fullSync, gameAt } from './game-state.test-helpers';
import { noActiveGameGuard } from './no-active-game.guard';

describe('noActiveGameGuard', () => {
  let incoming: Subject<string>;
  let disconnected: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    incoming = new Subject<string>();
    disconnected = signal(false);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        { provide: WebSocketService, useValue: { isDisconnected: disconnected.asReadonly() } }
      ]
    });
  });

  afterEach(() => vi.useRealTimers());

  const gameIsAt = (status: GameStatus) =>
    gameAt(TestBed.inject(GameStateService), message => incoming.next(JSON.stringify(message)), status);

  const runGuard = () => TestBed.runInInjectionContext(() =>
    noActiveGameGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

  it('redirects to the lobby when the game is pending', () => {
    TestBed.inject(GameStateService);
    gameIsAt('PENDING');

    const result = runGuard();

    expect(result).toEqual(TestBed.inject(Router).parseUrl('/pilot/lobby'));
  });

  it.each<GameStatus>(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
    'redirects to the play page when the game is %s', status => {
      TestBed.inject(GameStateService);
      gameIsAt(status);

      const result = runGuard();

      expect(result).toEqual(TestBed.inject(Router).parseUrl('/pilot/play'));
    });

  // Un rechargement de la page repart d'un état vide : le hub répond à l'authentification par un `game_state_sync`, que la garde attend (décision #356).
  it.each<GameStatus>(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
    'waits for the first sync and redirects to the play page when it brings a game that is %s, as after a reload', async status => {
      TestBed.inject(GameStateService);
      const result = runGuard();

      incoming.next(JSON.stringify(fullSync({ status })));

      expect(await result).toEqual(TestBed.inject(Router).parseUrl('/pilot/play'));
    });

  it('lets the navigation through when the hub says that no game is in progress', async () => {
    TestBed.inject(GameStateService);
    const result = runGuard();

    incoming.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: [] }));

    expect(await result).toBe(true);
  });

  it('lets the navigation through when the hub does not answer within 10 seconds, not before', async () => {
    vi.useFakeTimers();
    TestBed.inject(GameStateService);
    let decision: unknown;
    void Promise.resolve(runGuard()).then(result => (decision = result));

    await vi.advanceTimersByTimeAsync(9_999);
    expect(decision).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(decision).toBe(true);
  });

  it('lets the navigation through at once when the application is disconnected and no game is known', () => {
    TestBed.inject(GameStateService);
    disconnected.set(true);

    const result = runGuard();

    expect(result).toBe(true);
  });

  it.each<GameStatus>(['COMPLETED', 'IN_ERROR'])('lets the navigation through when the game is %s', status => {
    TestBed.inject(GameStateService);
    gameIsAt(status);

    const result = runGuard();

    expect(result).toBe(true);
  });

  it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_OPEN'])(
    'lets the navigation through when the application is disconnected, even if the game is %s', status => {
      TestBed.inject(GameStateService);
      gameIsAt(status);
      disconnected.set(true);

      const result = runGuard();

      expect(result).toBe(true);
    });
});
