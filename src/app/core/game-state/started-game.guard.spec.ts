import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { startedGameGuard } from './started-game.guard';
import { GameStateService, GameStatus } from './game-state.service';
import { gameAt } from './game-state.test-helpers';

describe('startedGameGuard', () => {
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
    startedGameGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

  it.each<GameStatus>(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
    'redirects to the pilot screen when the game is %s', status => {
      TestBed.inject(GameStateService);
      gameIsAt(status);

      const result = runGuard();

      expect(result).toEqual(TestBed.inject(Router).parseUrl('/pilot/play'));
    });

  it.each<GameStatus>(['PENDING', 'COMPLETED', 'IN_ERROR'])('lets the navigation through when the game is %s', status => {
    TestBed.inject(GameStateService);
    gameIsAt(status);

    const result = runGuard();

    expect(result).toBe(true);
  });

  it('lets the navigation through when no game is known', () => {
    TestBed.inject(GameStateService);

    const result = runGuard();

    expect(result).toBe(true);
  });
});
