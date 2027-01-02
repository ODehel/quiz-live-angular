import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, importProvidersFrom } from '@angular/core';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';
import { Observable, of, Subject, throwError } from 'rxjs';
import { provideRouter, Router } from '@angular/router';
import { GameStateService, GameStatus } from '../../core/game-state/game-state.service';
import { ToastService } from '../../core/toast/toast.service';
import { GameListPage, GameService } from '../../core/games/game.service';
import { LatestGames } from './latest-games';

@Component({ template: '' })
class BlankPage {}

describe('LatestGames', () => {
  let getAll: ReturnType<typeof vi.fn>;
  let getById: ReturnType<typeof vi.fn>;
  let initFromGame: ReturnType<typeof vi.fn>;
  let resumeOpenGame: ReturnType<typeof vi.fn>;

  const pageOf = (games: GameListPage['games']): GameListPage => ({ games, page: 1, total: games.length, totalPages: 1 });

  const render = (games: Observable<GameListPage> = of(pageOf([]))) => {
    getAll = vi.fn(() => games);
    getById = vi.fn();
    initFromGame = vi.fn();
    resumeOpenGame = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: GameService, useValue: { getAll, getById } },
        { provide: GameStateService, useValue: { initFromGame, resumeOpenGame, isActive: () => false, state: () => ({ gameId: null }) } },
        importProvidersFrom(LucideAngularModule.pick({ ArrowRight })),
        provideRouter([{ path: 'games', component: BlankPage }, { path: 'games/:id/results', component: BlankPage }, { path: 'pilot/lobby', component: BlankPage }, { path: 'pilot/play', component: BlankPage }]),
      ],
    });
    return TestBed.createComponent(LatestGames);
  };

  const game = (overrides: Partial<GameListPage['games'][number]> = {}) => ({
    id: 'game-1', quizName: 'Cinéma des années 80', status: 'COMPLETED' as const, createdAt: '2026-12-02T09:05:00.000Z', participantCount: 3,
    ...overrides,
  });
  // L'heure est celle du navigateur : on attend les composantes locales de la date, pas un fuseau figé.
  const localDate = (iso: string) => {
    const date = new Date(iso);
    const two = (value: number) => String(value).padStart(2, '0');
    return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`;
  };

  const element = (fixture: ComponentFixture<LatestGames>) => fixture.nativeElement as HTMLElement;
  const rows = (fixture: ComponentFixture<LatestGames>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="latest-game"]'));
  const textIn = (row: Element, testId: string) => row.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  it('asks the hub for the first page of the games, 4 to the page, which names their quizzes, and for nothing else (002 CA-1)', async () => {
    const games = new Subject<GameListPage>();

    const fixture: ComponentFixture<LatestGames> = render(games);
    await fixture.whenStable();

    expect(getAll).toHaveBeenCalledExactlyOnceWith(1, 4);
    expect(games.observed).toBe(true);
  });

  describe('the game handed to the dashboard (002 CA-41)', () => {
    // Les appels répondent après l'abonnement : le constructeur émet sinon avant que le test n'écoute.
    const handedWhen = async (answer: (games: Subject<GameListPage>) => void): Promise<unknown[]> => {
      const games = new Subject<GameListPage>();
      const fixture = render(games);
      const emitted: unknown[] = [];
      fixture.componentInstance.latest.subscribe(value => emitted.push(value));
      answer(games);
      games.complete();
      await fixture.whenStable();
      return emitted;
    };

    it('is the most recent game, with the name of its quiz', async () => {
      const emitted = await handedWhen(games => games.next(pageOf([game({ id: 'game-2', status: 'IN_ERROR' }), game({ id: 'game-1' })])));

      expect(emitted).toEqual([expect.objectContaining({ id: 'game-2', status: 'IN_ERROR', quizName: 'Cinéma des années 80' })]);
    });

    it('is nothing when there is no game', async () => {
      expect(await handedWhen(games => games.next(pageOf([])))).toEqual([null]);
    });

    it('is nothing when the games cannot be read', async () => {
      expect(await handedWhen(games => games.error(new HttpErrorResponse({ status: 500 })))).toEqual([null]);
    });
  });

  it('is titled "Dernières parties", whatever the call answers', async () => {
    const fixture = render(new Subject<GameListPage>());

    await fixture.whenStable();

    expect(element(fixture).querySelector('[data-testid="latest-games-title"]')?.textContent?.trim()).toBe('Dernières parties');
  });

  it('stops listening to the call once it is destroyed, so that a late answer reaches nobody', async () => {
    const games = new Subject<GameListPage>();
    const fixture = render(games);
    await fixture.whenStable();
    expect(games.observed).toBe(true);

    fixture.destroy();

    expect(games.observed).toBe(false);
    expect(() => {
      games.next(pageOf([game()]));
      games.complete();
    }).not.toThrow();
  });

  describe('a row', () => {
    it('shows the name of the quiz, the status of the game and its creation date, in the order of the hub (002 CA-13)', async () => {
      const fixture = render(
        of(pageOf([game(), game({ id: 'game-2', quizName: 'Capitales', status: 'PENDING', createdAt: '2026-12-01T18:45:00.000Z' })])),
      );

      await fixture.whenStable();

      const [first, second] = rows(fixture);
      expect(rows(fixture).length).toBe(2);
      expect(textIn(first, 'latest-game-quiz')).toBe('Cinéma des années 80');
      expect(textIn(first, 'latest-game-status')).toBe('Terminée');
      expect(textIn(first, 'latest-game-date')).toBe(localDate('2026-12-02T09:05:00.000Z'));
      expect(textIn(second, 'latest-game-quiz')).toBe('Capitales');
      expect(textIn(second, 'latest-game-status')).toBe('En attente');
      expect(textIn(second, 'latest-game-date')).toBe(localDate('2026-12-01T18:45:00.000Z'));
    });

    it('shows the name of a quiz deleted since, which only the game still carries (002 CA-13, hub decision #304)', async () => {
      const fixture = render(of(pageOf([game({ quizName: 'Quiz supprimé' })])));

      await fixture.whenStable();

      expect(textIn(rows(fixture)[0], 'latest-game-quiz')).toBe('Quiz supprimé');
    });
  });

  it('leads to all the games from its header, whatever the call answers (002 CA-13)', async () => {
    const fixture = render(new Subject<GameListPage>());
    await fixture.whenStable();
    const link = element(fixture).querySelector<HTMLAnchorElement>('[data-testid="latest-games-all"]');
    expect(link?.textContent?.trim()).toBe('Toutes les parties');

    link?.click();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/games');
  });

  it.each([
    [1, '1 joueur'],
    [2, '2 joueurs'],
  ])('tells that a game has %i participant(s): "%s" (002 CA-13)', async (participantCount, players) => {
    const fixture = render(of(pageOf([game({ participantCount })])));

    await fixture.whenStable();

    expect(textIn(rows(fixture)[0], 'latest-game-players')).toBe(players);
  });

  it.each<[GameStatus, boolean]>([
    ['PENDING', false],
    ['OPEN', true],
    ['QUESTION_TITLE', true],
    ['QUESTION_OPEN', true],
    ['QUESTION_BUZZED', true],
    ['QUESTION_CLOSED', true],
    ['COMPLETED', false],
    ['IN_ERROR', false],
  ])('highlights the row of a started game and no other: %s, %s (002 CA-13)', async (status, highlighted) => {
    const fixture = render(of(pageOf([game({ status })])));

    await fixture.whenStable();

    expect(rows(fixture)[0].classList.contains('active')).toBe(highlighted);
  });

  describe('while the call is pending', () => {
    const loadingOf = (fixture: ComponentFixture<LatestGames>) =>
      element(fixture).querySelector('[data-testid="latest-games-loading"]');

    it('shows a loading indicator and no row, then the rows in its place (002 CA-4, list part)', async () => {
      const games = new Subject<GameListPage>();
      const fixture = render(games);
      await fixture.whenStable();
      expect(loadingOf(fixture)).not.toBeNull();
      expect(rows(fixture).length).toBe(0);

      games.next(pageOf([game()]));
      games.complete();
      await fixture.whenStable();

      expect(loadingOf(fixture)).toBeNull();
      expect(rows(fixture).length).toBe(1);
    });
  });

  describe('when the call fails (002 CA-5, list part)', () => {
    const refused = () => throwError(() => new HttpErrorResponse({ status: 500 }));
    const unavailableOf = (fixture: ComponentFixture<LatestGames>) =>
      element(fixture).querySelector('[data-testid="latest-games-unavailable"]');

    it('shows a dash instead of the list and stops the loading indicator when the games cannot be read', async () => {
      const fixture = render(refused());

      await fixture.whenStable();

      expect(unavailableOf(fixture)?.textContent?.trim()).toBe('—');
      expect(rows(fixture).length).toBe(0);
      expect(element(fixture).querySelector('[data-testid="latest-games-loading"]')).toBeNull();
    });
  });

  describe('the view button', () => {
    const viewOf = (row: Element) => row.querySelector<HTMLButtonElement>('[data-testid="latest-game-view"]');

    it('is offered on a pending game and reads "Voir" (002 CA-16)', async () => {
      const fixture = render(of(pageOf([game({ status: 'PENDING' })])));

      await fixture.whenStable();

      expect(viewOf(rows(fixture)[0])?.textContent?.trim()).toBe('Voir');
    });

    it('is offered on an open game, between two questions or before the first, and reads "Voir" (002 CA-15, decision #306)', async () => {
      const fixture = render(of(pageOf([game({ status: 'OPEN' })])));

      await fixture.whenStable();

      expect(viewOf(rows(fixture)[0])?.textContent?.trim()).toBe('Voir');
    });

    it('is offered on a completed game, and opens its results from its address on a click (002 CA-14, 006 CA-4)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-9', status: 'COMPLETED' })])));
      await fixture.whenStable();

      expect(viewOf(rows(fixture)[0])?.textContent?.trim()).toBe('Voir');
      viewOf(rows(fixture)[0])?.click();
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/games/game-9/results');
    });

    it('is offered on a game in error, and opens its partial results from its address on a click (002 CA-14, hub decision #297)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-9', status: 'IN_ERROR' })])));
      await fixture.whenStable();

      expect(viewOf(rows(fixture)[0])?.textContent?.trim()).toBe('Voir');
      viewOf(rows(fixture)[0])?.click();
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/games/game-9/results');
    });

    it.each<GameStatus>(['QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
      'is not offered on a %s game: only a pending, an open, a completed or an interrupted game is opened from the dashboard (002 CA-14, decision #306)',
      async status => {
        const fixture = render(of(pageOf([game({ status })])));

        await fixture.whenStable();

        expect(viewOf(rows(fixture)[0])).toBeNull();
      },
    );

    describe('a click', () => {
      const pending = { id: 'game-1', quizId: 'quiz-1', status: 'PENDING' as const, participants: [{ order: 1, name: 'Alice' }, { order: 2, name: 'Bob' }] };
      const clickView = async (fixture: ComponentFixture<LatestGames>) => {
        element(fixture).querySelector<HTMLButtonElement>('[data-testid="latest-game-view"]')?.click();
        await fixture.whenStable();
      };

      it('reads the game, hydrates the state with it, then opens the lobby (002 CA-16, same rule as 006 CA-5)', async () => {
        const calls: string[] = [];
        const fixture = render(of(pageOf([game({ id: 'game-1', status: 'PENDING' })])));
        getById.mockImplementation(async () => { calls.push('read'); return pending; });
        initFromGame.mockImplementation(() => { calls.push(`hydrate:${TestBed.inject(Router).url}:${TestBed.inject(Router).currentNavigation() === null ? 'idle' : 'navigating'}`); });
        await fixture.whenStable();

        await clickView(fixture);

        expect(getById).toHaveBeenCalledExactlyOnceWith('game-1');
        expect(initFromGame).toHaveBeenCalledExactlyOnceWith(pending);
        expect(calls).toEqual(['read', 'hydrate:/:idle']);
        expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
      });

      it.each([
        { cause: 'the game is gone (404)', failure: () => Promise.reject(new HttpErrorResponse({ status: 404 })) },
        { cause: 'the hub fails (500)', failure: () => Promise.reject(new HttpErrorResponse({ status: 500 })) },
        { cause: 'the network is down', failure: () => Promise.reject(new Error('offline')) },
      ])('gives the same warning and changes nothing when the read fails because $cause', async ({ failure }) => {
        const fixture = render(of(pageOf([game({ id: 'game-1', status: 'PENDING' })])));
        getById.mockImplementation(failure);
        await fixture.whenStable();

        await clickView(fixture);

        expect(TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration })))
          .toEqual([{ message: 'La partie n\'a pas pu être ouverte', type: 'error', duration: 4000 }]);
        expect(initFromGame).not.toHaveBeenCalled();
        expect(TestBed.inject(Router).url).toBe('/');
        expect(getAll).toHaveBeenCalledTimes(1);
        expect(rows(fixture)).toHaveLength(1);
      });

      it.each<GameStatus>(['OPEN', 'QUESTION_OPEN', 'COMPLETED', 'IN_ERROR'])(
        'warns with "La partie n\'a pas pu être ouverte" and hydrates nothing when the hub now reads the game %s, not pending', async status => {
          const fixture = render(of(pageOf([game({ id: 'game-1', status: 'PENDING' })])));
          getById.mockResolvedValue({ ...pending, status });
          await fixture.whenStable();

          await clickView(fixture);

          expect(TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration })))
            .toEqual([{ message: 'La partie n\'a pas pu être ouverte', type: 'error', duration: 4000 }]);
          expect(initFromGame).not.toHaveBeenCalled();
          expect(TestBed.inject(Router).url).toBe('/');
          expect(getAll).toHaveBeenCalledTimes(1);
        });
    });

    it('resumes an open game from the hub and opens the pilot screen, same rule as the list (002 CA-15, decision #306)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'OPEN' })])));
      resumeOpenGame.mockResolvedValue(true);
      await fixture.whenStable();

      viewOf(rows(fixture)[0])?.click();
      await fixture.whenStable();

      expect(resumeOpenGame).toHaveBeenCalledExactlyOnceWith('game-1');
      expect(getById).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });
  });
});
