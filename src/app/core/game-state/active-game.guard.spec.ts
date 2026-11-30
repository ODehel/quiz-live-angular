import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { activeGameGuard } from './active-game.guard';
import { GameStateService } from './game-state.service';
import { fullSync } from './game-state.test-helpers';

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

  const gameIsAt = (status: string) => incoming.next(JSON.stringify(fullSync({ status })));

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

  it.each(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
    'lets the navigation through when the game is %s', status => {
      TestBed.inject(GameStateService);
      gameIsAt(status);

      const result = runGuard();

      expect(result).toBe(true);
    });

  it.each(['COMPLETED', 'IN_ERROR'])('redirects to the dashboard when the game is %s', status => {
    TestBed.inject(GameStateService);
    gameIsAt(status);

    const result = runGuard();

    expect(result).toEqual(TestBed.inject(Router).parseUrl('/dashboard'));
  });
});
