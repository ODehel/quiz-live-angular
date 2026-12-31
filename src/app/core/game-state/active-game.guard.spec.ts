import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { activeGameGuard } from './active-game.guard';
import { GameStateService, GameStatus } from './game-state.service';
import { fullSync, gameAt } from './game-state.test-helpers';

describe('activeGameGuard', () => {
  let incoming: Subject<string>;

  beforeEach(() => {
    incoming = new Subject<string>();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) }
      ]
    });
  });

  const gameIsAt = (status: GameStatus) =>
    gameAt(TestBed.inject(GameStateService), message => incoming.next(JSON.stringify(message)), status);

  const runGuard = () => TestBed.runInInjectionContext(() =>
    activeGameGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

  it('lets the navigation through when the game is pending', () => {
    TestBed.inject(GameStateService);
    gameIsAt('PENDING');

    const result = runGuard();

    expect(result).toBe(true);
  });

  // Un rechargement de la page repart d'un état vide : le hub répond à l'authentification par un `game_state_sync`, partiel au moins, que le guard attend (décision #346).
  const hubHasAnswered = (changes: Record<string, unknown> = {}) => incoming.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: [], ...changes }));

  it('redirects to the dashboard when the hub says that no game is in progress, as after a reload', async () => {
    TestBed.inject(GameStateService);
    hubHasAnswered();

    const result = await runGuard();

    expect(result).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
  });

  it.each<GameStatus>(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
    'waits for the first sync and lets the navigation through when it brings a game that is %s, as after a reload', async status => {
      TestBed.inject(GameStateService);
      const result = runGuard();

      incoming.next(JSON.stringify(fullSync({ status })));

      await expect(result).resolves.toBe(true);
    });

  it('does not decide before the hub has answered', async () => {
    TestBed.inject(GameStateService);
    let decided = false;
    void Promise.resolve(runGuard()).then(() => (decided = true));

    await Promise.resolve();

    expect(decided).toBe(false);
  });

  it('redirects to the dashboard when the hub does not answer within 10 seconds', async () => {
    vi.useFakeTimers();
    TestBed.inject(GameStateService);
    const result = runGuard();

    await vi.advanceTimersByTimeAsync(10_000);

    await expect(result).resolves.toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
    vi.useRealTimers();
  });

  it.each<GameStatus>(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
    'lets the navigation through when the game is %s', status => {
      TestBed.inject(GameStateService);
      gameIsAt(status);

      const result = runGuard();

      expect(result).toBe(true);
    });

  it.each<GameStatus>(['COMPLETED', 'IN_ERROR'])('redirects to the dashboard when the game is %s', status => {
    TestBed.inject(GameStateService);
    gameIsAt(status);

    const result = runGuard();

    expect(result).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
  });
});
