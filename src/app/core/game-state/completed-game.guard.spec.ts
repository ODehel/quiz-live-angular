import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { completedGameGuard } from './completed-game.guard';
import { GameStateService } from './game-state.service';
import { fullSync, gameCompleted } from './game-state.test-helpers';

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

  const gameIsAt = (status: string) => incoming.next(JSON.stringify(fullSync({ status })));

  const runGuard = () => TestBed.runInInjectionContext(() =>
    completedGameGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

  it('redirects to the dashboard when no game is known, as after a reload of the page', () => {
    TestBed.inject(GameStateService);

    const result = runGuard();

    expect(result).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
  });

  it.each(['PENDING', 'OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED', 'IN_ERROR'])(
    'redirects to the dashboard when the game is %s', status => {
      TestBed.inject(GameStateService);
      gameIsAt(status);

      const result = runGuard();

      expect(result).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
    });

  it('lets the navigation through when the game is COMPLETED, which the hub announces by game_completed alone', () => {
    TestBed.inject(GameStateService);
    incoming.next(JSON.stringify(gameCompleted()));

    const result = runGuard();

    expect(result).toBe(true);
  });
});
