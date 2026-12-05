import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { completedGameGuard } from './completed-game.guard';
import { GameStateService, GameStatus } from './game-state.service';
import { completedSync, fullSync, gameAt, gameCompleted } from './game-state.test-helpers';

describe('completedGameGuard', () => {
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

  // Le hub répond toujours à l'authentification par un `game_state_sync`, partiel au moins : le guard n'attend que lui (décision #195).
  const hubHasAnswered = () => incoming.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: [] }));

  const gameIsAt = (status: GameStatus) => {
    gameAt(TestBed.inject(GameStateService), message => incoming.next(JSON.stringify(message)), status);
    hubHasAnswered();
  };

  const runGuard = () => TestBed.runInInjectionContext(() =>
    completedGameGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

  it('redirects to the dashboard when no game is known, as after a reload of the page', async () => {
    TestBed.inject(GameStateService);
    hubHasAnswered();

    const result = await runGuard();

    expect(result).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
  });

  it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED', 'IN_ERROR'])(
    'redirects to the dashboard when the game is %s', async status => {
      TestBed.inject(GameStateService);
      gameIsAt(status);

      const result = await runGuard();

      expect(result).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
    });

  it('lets the navigation through when the game is COMPLETED, which the hub announces by game_completed alone', async () => {
    TestBed.inject(GameStateService);
    incoming.next(JSON.stringify(gameCompleted()));

    const result = await runGuard();

    expect(result).toBe(true);
  });

  describe('waiting for the first game_state_sync (decisions #191, #192 and #195)', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    // Lance le guard et note ce qu'il rend ; `PENDING_OUTCOME` tant qu'il attend.
    const PENDING_OUTCOME = Symbol('pending');
    const startGuard = () => {
      const seen: { outcome: unknown } = { outcome: PENDING_OUTCOME };
      void Promise.resolve(runGuard()).then(outcome => (seen.outcome = outcome));
      return seen;
    };
    const flush = () => vi.advanceTimersByTimeAsync(0);

    it('waits for the hub, then opens the results of the COMPLETED game that its first sync carries, as after a reload of the results page', async () => {
      TestBed.inject(GameStateService);
      const guard = startGuard();
      await flush();
      expect(guard.outcome).toBe(PENDING_OUTCOME);

      incoming.next(JSON.stringify(completedSync()));
      await flush();

      expect(guard.outcome).toBe(true);
    });

    it.each<[string, Record<string, unknown>]>([
      ['a partial one', { type: 'game_state_sync', connected_buzzers: [] }],
      ['a PENDING one', fullSync()],
      ['an active one, which the service ignores (decision #182)', fullSync({ status: 'QUESTION_OPEN' })],
      ['a COMPLETED one without ranking, which the service rejects (decision #192)', completedSync({ ranking: null })],
    ])('redirects to the dashboard once the first sync is %s', async (_case, sync) => {
      TestBed.inject(GameStateService);
      const guard = startGuard();

      incoming.next(JSON.stringify(sync));
      await flush();

      expect(guard.outcome).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
    });

    it('redirects to the dashboard at once when the hub has already answered with a sync that carries no finished game', async () => {
      TestBed.inject(GameStateService);
      hubHasAnswered();

      const guard = startGuard();
      await flush();

      expect(guard.outcome).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
    });

    it('redirects to the dashboard when the first sync is the finished game of another game than the one in the lobby (decision #195)', async () => {
      gameAt(TestBed.inject(GameStateService), message => incoming.next(JSON.stringify(message)), 'PENDING');
      const guard = startGuard();

      incoming.next(JSON.stringify(completedSync({ game_id: 'game-0' })));
      await flush();

      expect(guard.outcome).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
    });

    it('keeps waiting for 10 seconds, then redirects to the dashboard with the state in memory when the hub has said nothing (decision #192)', async () => {
      TestBed.inject(GameStateService);
      const guard = startGuard();

      await vi.advanceTimersByTimeAsync(9_999);
      expect(guard.outcome).toBe(PENDING_OUTCOME);
      await vi.advanceTimersByTimeAsync(1);

      expect(guard.outcome).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
    });

    it('lets the navigation through at once when the game is already COMPLETED, without any sync', async () => {
      TestBed.inject(GameStateService);
      incoming.next(JSON.stringify(gameCompleted()));

      const guard = startGuard();
      await flush();

      expect(guard.outcome).toBe(true);
    });
  });
});
