import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { activeGameGuard } from './active-game.guard';
import { GameStateService, GameStatus } from './game-state.service';
import { gameAt } from './game-state.test-helpers';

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

  it('redirects to the dashboard when no game is known', () => {
    TestBed.inject(GameStateService);

    const result = runGuard();

    expect(result).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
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
