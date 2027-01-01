import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { GameStateService, GameStatus } from '../../core/game-state/game-state.service';
import { ToastService } from '../../core/toast/toast.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { QuizService, QuizSummary } from '../../core/quizzes/quiz.service';
import { GameListPage, GameService } from '../../core/games/game.service';
import { GameList } from './game-list';

@Component({ template: '' })
class BlankPage {}

describe('GameList', () => {
  let getAll: ReturnType<typeof vi.fn>;
  let getById: ReturnType<typeof vi.fn>;
  let initFromGame: ReturnType<typeof vi.fn>;
  let deleteGame: ReturnType<typeof vi.fn>;
  let reset: ReturnType<typeof vi.fn>;
  let resumeOpenGame: ReturnType<typeof vi.fn>;
  let gameInMemory: ReturnType<typeof signal<{ gameId: string | null }>>;
  let ask: ReturnType<typeof vi.fn<ConfirmationService['ask']>>;
  let piloting: ReturnType<typeof signal<boolean>>;
  let disconnected: ReturnType<typeof signal<boolean>>;

  const pageOf = (games: GameListPage['games'], paging: Partial<Omit<GameListPage, 'games'>> = {}): GameListPage => ({
    games, page: 1, total: games.length, totalPages: 1, ...paging,
  });

  const render = (
    games: Observable<GameListPage> | ((page: number) => Observable<GameListPage>) = of(pageOf([])),
    quizzes: Observable<QuizSummary[]> = of([]),
  ) => {
    piloting = signal(false);
    disconnected = signal(false);
    getAll = vi.fn(typeof games === 'function' ? games : () => games);
    getById = vi.fn();
    initFromGame = vi.fn();
    deleteGame = vi.fn();
    reset = vi.fn();
    resumeOpenGame = vi.fn();
    gameInMemory = signal({ gameId: null });
    ask = vi.fn<ConfirmationService['ask']>(() => new Promise<boolean>(() => undefined));
    TestBed.configureTestingModule({
      providers: [
        { provide: GameService, useValue: { getAll, getById, delete: deleteGame } },
        { provide: QuizService, useValue: { list: () => quizzes } },
        { provide: GameStateService, useValue: { isPiloting: piloting.asReadonly(), isActive: piloting.asReadonly(), initFromGame, reset, resumeOpenGame, state: gameInMemory.asReadonly() } },
        { provide: ConfirmationService, useValue: { ask } },
        { provide: WebSocketService, useValue: { isDisconnected: disconnected.asReadonly() } },
        provideRouter([{ path: 'games/new', component: BlankPage }, { path: 'games/:id/results', component: BlankPage }, { path: 'pilot/lobby', component: BlankPage }, { path: 'pilot/play', component: BlankPage }, { path: 'dashboard', component: BlankPage }]),
      ],
    });
    return TestBed.createComponent(GameList);
  };

  const game = (overrides: Partial<GameListPage['games'][number]> = {}) => ({
    id: 'game-1', quizId: 'quiz-1', quizName: 'Cinéma des années 80', status: 'COMPLETED' as const, createdAt: '2026-12-02T09:05:00.000Z', participantCount: 3,
    ...overrides,
  });
  const quizzes: QuizSummary[] = [{ id: 'quiz-1', name: 'Cinéma des années 80' }, { id: 'quiz-2', name: 'Capitales' }];
  // L'heure est celle du navigateur : on attend les composantes locales de la date, pas un fuseau figé.
  const localDate = (iso: string) => {
    const date = new Date(iso);
    const two = (value: number) => String(value).padStart(2, '0');
    return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`;
  };

  const element = (fixture: ComponentFixture<GameList>) => fixture.nativeElement as HTMLElement;
  const rows = (fixture: ComponentFixture<GameList>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="game-row"]'));
  const textIn = (row: Element, testId: string) => row.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  it('is titled "Parties"', async () => {
    const fixture = render();

    await fixture.whenStable();

    expect(element(fixture).querySelector('[data-testid="games-title"]')?.textContent?.trim()).toBe('Parties');
  });

  describe('loading', () => {
    it('asks the hub for the first page of the games and for the quizzes, both at once', async () => {
      const games = new Subject<GameListPage>();
      const quizzes = new Subject<QuizSummary[]>();

      const fixture = render(games, quizzes);
      await fixture.whenStable();

      expect(getAll).toHaveBeenCalledWith(1);
      expect(games.observed).toBe(true);
      expect(quizzes.observed).toBe(true);
    });

    it('shows no list until both the games and the quizzes have arrived', async () => {
      const games = new Subject<GameListPage>();
      const quizzes$ = new Subject<QuizSummary[]>();
      const fixture = render(games, quizzes$);
      await fixture.whenStable();
      expect(element(fixture).querySelector('[data-testid="games-table"]')).toBeNull();

      games.next(pageOf([game()]));
      games.complete();
      await fixture.whenStable();
      expect(element(fixture).querySelector('[data-testid="games-table"]')).toBeNull();

      quizzes$.next(quizzes);
      quizzes$.complete();
      await fixture.whenStable();
      expect(rows(fixture).length).toBe(1);
    });
  });

  describe('a row', () => {
    it('writes the hour on 24 hours: 15:30 reads 15:30, not 03:30', async () => {
      // Construite à l'heure locale : l'heure affichée ne dépend pas du fuseau de la machine.
      const afternoon = new Date(2026, 11, 2, 15, 30).toISOString();
      const fixture = render(of(pageOf([game({ createdAt: afternoon })])), of(quizzes));

      await fixture.whenStable();

      expect(textIn(rows(fixture)[0], 'game-created')).toBe('02/12/2026 15:30');
    });

    it('shows the name of the quiz, the status of the game, its creation date and its number of participants', async () => {
      const fixture = render(of(pageOf([game()])), of(quizzes));

      await fixture.whenStable();

      const [row] = rows(fixture);
      expect(textIn(row, 'game-quiz')).toBe('Cinéma des années 80');
      expect(textIn(row, 'game-status')).toBe('Terminée');
      expect(textIn(row, 'game-created')).toBe(localDate('2026-12-02T09:05:00.000Z'));
      expect(textIn(row, 'game-participants')).toBe('3');
    });

    it('shows the name of a quiz deleted since, which only the game still carries (006 CA-2, hub decision #304)', async () => {
      const fixture = render(of(pageOf([game({ quizId: 'quiz-gone', quizName: 'Quiz supprimé' })])), of(quizzes));

      await fixture.whenStable();

      expect(textIn(rows(fixture)[0], 'game-quiz')).toBe('Quiz supprimé');
    });
  });

  describe('the table', () => {
    it('is headed Quiz, Statut, Créée le, Participants and Actions', async () => {
      const fixture = render(of(pageOf([game()])), of(quizzes));

      await fixture.whenStable();

      const headers = Array.from(element(fixture).querySelectorAll('th')).map(header => header.textContent?.trim());
      expect(headers).toEqual(['Quiz', 'Statut', 'Créée le', 'Participants', 'Actions']);
    });

    it('lets a game in error be viewed and deleted: its row offers "Voir" then "Supprimer" (006 CA-4 and CA-7)', async () => {
      const fixture = render(of(pageOf([game({ status: 'IN_ERROR' })])), of(quizzes));

      await fixture.whenStable();

      expect(Array.from(element(fixture).querySelectorAll('tbody button')).map(button => button.textContent?.trim())).toEqual(['Voir', 'Supprimer']);
      expect(element(fixture).querySelectorAll('tbody a')).toHaveLength(0);
    });

    it('lets a completed game be viewed but not deleted: its row offers "Voir" alone', async () => {
      const fixture = render(of(pageOf([game({ status: 'COMPLETED' })])), of(quizzes));

      await fixture.whenStable();

      expect(Array.from(element(fixture).querySelectorAll('tbody button')).map(button => button.textContent?.trim())).toEqual(['Voir']);
    });

    it('lists the games in the order of the hub', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-b', quizId: 'quiz-2', quizName: 'Capitales' }), game({ id: 'game-a' })])), of(quizzes));

      await fixture.whenStable();

      expect(rows(fixture).map(row => textIn(row, 'game-quiz'))).toEqual(['Capitales', 'Cinéma des années 80']);
    });
  });

  describe('without any game', () => {
    it('says "Aucune partie" instead of the list', async () => {
      const fixture = render(of(pageOf([], { total: 0, totalPages: 0 })), of(quizzes));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="games-empty"]')?.textContent?.trim()).toBe('Aucune partie');
      expect(element(fixture).querySelector('[data-testid="games-table"]')).toBeNull();
    });

    it('says nothing on a page past the last one, which the hub answers with an empty list while games exist', async () => {
      const fixture = render(of(pageOf([], { page: 5, total: 22, totalPages: 2 })), of(quizzes));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="games-empty"]')).toBeNull();
      expect(rows(fixture)).toEqual([]);
    });
  });

  describe('when the hub fails', () => {
    const failure = () => throwError(() => new Error('hub down'));

    it.each([
      ['the games', () => render(failure(), of(quizzes))],
      ['the quizzes', () => render(of(pageOf([game()])), failure())],
      ['both', () => render(failure(), failure())],
    ])('replaces the whole list with a sober message when %s cannot be loaded', async (_, renderFailing) => {
      const fixture = renderFailing();

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="games-error"]')?.textContent?.trim())
        .toBe('Impossible de charger les parties. Rechargez la page pour réessayer.');
      expect(element(fixture).querySelector('[data-testid="games-table"]')).toBeNull();
      expect(element(fixture).querySelector('[data-testid="games-empty"]')).toBeNull();
      // Aucun « Réessayer » : le seul bouton de la page reste celui de l'en-tête.
      expect(Array.from(element(fixture).querySelectorAll('button')).map(button => button.textContent?.trim()))
        .toEqual(['Nouvelle partie']);
    });

    it('shows no message when everything loads', async () => {
      const fixture = render(of(pageOf([game()])), of(quizzes));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="games-error"]')).toBeNull();
    });
  });

  describe('paging', () => {
    const pages = (page: number) => of(page === 1
      ? pageOf([game({ id: 'game-1' })], { page: 1, total: 22, totalPages: 2 })
      : pageOf([game({ id: 'game-21', quizId: 'quiz-2', quizName: 'Capitales' })], { page, total: 22, totalPages: 2 }));
    const part = (fixture: ComponentFixture<GameList>, testId: string) =>
      element(fixture).querySelector(`[data-testid="${testId}"]`) as HTMLElement;

    it('shows the paginator, on the page and the number of pages of the hub', async () => {
      const fixture = render(pages, of(quizzes));

      await fixture.whenStable();

      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 2');
    });

    it('leaves the paginator out when everything fits on one page', async () => {
      const fixture = render(of(pageOf([game()])), of(quizzes));

      await fixture.whenStable();

      expect(element(fixture).querySelector('app-paginator')).toBeNull();
    });

    it('loads and shows the next page on "Suivant"', async () => {
      const fixture = render(pages, of(quizzes));
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(getAll).toHaveBeenLastCalledWith(2);
      expect(rows(fixture).map(row => textIn(row, 'game-quiz'))).toEqual(['Capitales']);
      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 2 sur 2');
    });

    it('loads the previous page again on "Précédent"', async () => {
      const fixture = render(pages, of(quizzes));
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      part(fixture, 'paginator-previous').click();
      await fixture.whenStable();

      expect(getAll).toHaveBeenLastCalledWith(1);
      expect(rows(fixture).map(row => textIn(row, 'game-quiz'))).toEqual(['Cinéma des années 80']);
    });

    it('drops a page that was asked for, then replaced by another one, when it answers late', async () => {
      const third = new Subject<GameListPage>();
      const threePages = (page: number) => (page === 3
        ? third
        : of(pageOf([game({ id: `game-${page}`, quizId: page === 1 ? 'quiz-1' : 'quiz-2', quizName: page === 1 ? 'Cinéma des années 80' : 'Capitales' })], { page, total: 50, totalPages: 3 })));
      const fixture = render(threePages, of(quizzes));
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();
      expect(getAll).toHaveBeenLastCalledWith(3);

      part(fixture, 'paginator-previous').click();
      await fixture.whenStable();
      third.next(pageOf([game({ id: 'game-3', quizId: 'quiz-2', quizName: 'Capitales' })], { page: 3, total: 50, totalPages: 3 }));
      third.complete();
      await fixture.whenStable();

      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 3');
      expect(rows(fixture).map(row => textIn(row, 'game-quiz'))).toEqual(['Cinéma des années 80']);
    });

    it('replaces the list with the message when the page asked for cannot be loaded', async () => {
      const fixture = render(page => (page === 1 ? pages(1) : throwError(() => new Error('hub down'))), of(quizzes));
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(part(fixture, 'games-error')).not.toBeNull();
      expect(element(fixture).querySelector('[data-testid="games-table"]')).toBeNull();
    });
  });

  describe('the new game button', () => {
    const buttonOf = (fixture: ComponentFixture<GameList>) =>
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="new-game-button"]');
    const click = async (fixture: ComponentFixture<GameList>) => {
      buttonOf(fixture)?.click();
      await fixture.whenStable();
    };
    const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type }) => ({ message, type }));

    it('is in the header, next to the title, and reads "Nouvelle partie"', async () => {
      const fixture = render();

      await fixture.whenStable();

      const header = element(fixture).querySelector('.page-header');
      expect(header?.querySelector('[data-testid="games-title"]')).not.toBeNull();
      expect(header?.querySelector('[data-testid="new-game-button"]')?.textContent?.trim()).toBe('Nouvelle partie');
    });

    it('is there while the list is loading and when it failed to load', async () => {
      const loading = render(new Subject<GameListPage>(), new Subject<QuizSummary[]>());
      await loading.whenStable();
      expect(buttonOf(loading)).not.toBeNull();

      TestBed.resetTestingModule();
      const failed = render(throwError(() => new Error('hub down')));
      await failed.whenStable();
      expect(buttonOf(failed)).not.toBeNull();
    });

    it('leads to /games/new when no game is being piloted, without a toast', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture);

      expect(TestBed.inject(Router).url).toBe('/games/new');
      expect(toasts()).toEqual([]);
    });

    it('warns with "Une partie est déjà en cours" and does not navigate when a game is being piloted', async () => {
      const fixture = render();
      piloting.set(true);
      await fixture.whenStable();

      await click(fixture);

      expect(toasts()).toEqual([{ message: 'Une partie est déjà en cours', type: 'warning' }]);
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('ignores the state of a game while disconnected, which is stale: it leads to /games/new', async () => {
      const fixture = render();
      piloting.set(true);
      disconnected.set(true);
      await fixture.whenStable();

      await click(fixture);

      expect(TestBed.inject(Router).url).toBe('/games/new');
      expect(toasts()).toEqual([]);
    });
  });

  describe('the delete button', () => {
    const deleteButtons = (fixture: ComponentFixture<GameList>) =>
      rows(fixture).map(row => row.querySelector('[data-testid="game-delete"]'));

    it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
      'is offered on a %s game and reads "Supprimer" (006 CA-7, decision #184)', async status => {
        const fixture = render(of(pageOf([game({ status })])), of(quizzes));

        await fixture.whenStable();

        expect(deleteButtons(fixture)[0]?.textContent?.trim()).toBe('Supprimer');
      });
  });

  describe('a click on the delete button', () => {
    const clickDelete = async (fixture: ComponentFixture<GameList>, index = 0) => {
      element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="game-delete"]')[index].click();
      await fixture.whenStable();
    };

    it('asks for a destructive confirmation that names the quiz of the game, before any request (006 CA-8, decision #165)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'OPEN' })])), of(quizzes));
      await fixture.whenStable();

      await clickDelete(fixture);

      expect(ask).toHaveBeenCalledExactlyOnceWith({
        title: 'Supprimer la partie en cours ?',
        message: 'La partie « Cinéma des années 80 » et ses scores seront supprimés.',
        confirmLabel: 'Supprimer',
        cancelLabel: 'Poursuivre la partie',
        variant: 'destructive',
      });
      expect(deleteGame).not.toHaveBeenCalled();
    });

    it('words the confirmation for a game in error as such, and offers to keep it (006 CA-7 and CA-8)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'IN_ERROR' })])), of(quizzes));
      await fixture.whenStable();

      await clickDelete(fixture);

      expect(ask).toHaveBeenCalledExactlyOnceWith({
        title: 'Supprimer la partie en erreur ?',
        message: 'La partie « Cinéma des années 80 » et ses scores seront supprimés.',
        confirmLabel: 'Supprimer',
        cancelLabel: 'Conserver la partie',
        variant: 'destructive',
      });
      expect(deleteGame).not.toHaveBeenCalled();
    });

    it('deletes a game in error once the confirmation is accepted (006 CA-9)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'IN_ERROR' })])), of(quizzes));
      ask.mockResolvedValue(true);
      deleteGame.mockResolvedValue(undefined);
      await fixture.whenStable();

      await clickDelete(fixture);

      expect(deleteGame).toHaveBeenCalledExactlyOnceWith('game-1');
    });

    it('deletes the game of the clicked row once the confirmation is accepted (006 CA-9)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'PENDING' }), game({ id: 'game-2', status: 'OPEN' })])), of(quizzes));
      ask.mockResolvedValue(true);
      deleteGame.mockResolvedValue(undefined);
      await fixture.whenStable();

      await clickDelete(fixture, 1);

      expect(deleteGame).toHaveBeenCalledExactlyOnceWith('game-2');
    });

    describe('once the hub has deleted the game', () => {
      // Un hub doublé : `delete` retire la partie, `getAll` rend les parties restantes, vingt par page.
      const renderWithHub = (count: number) => {
        let remaining = Array.from({ length: count }, (_, index) => game({ id: `game-${index + 1}`, status: 'OPEN' }));
        const fixture = render(page => of(pageOf(
          remaining.slice((page - 1) * 20, page * 20),
          { page, total: remaining.length, totalPages: Math.ceil(remaining.length / 20) },
        )), of(quizzes));
        ask.mockResolvedValue(true);
        deleteGame.mockImplementation(async (id: string) => { remaining = remaining.filter(candidate => candidate.id !== id); });
        return fixture;
      };

      it('reloads the current page, not the first one, and shows what the hub now lists (006 CA-9)', async () => {
        const fixture = renderWithHub(25);
        await fixture.whenStable();
        element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
        await fixture.whenStable();
        expect(rows(fixture)).toHaveLength(5);

        await clickDelete(fixture);

        expect(getAll).toHaveBeenLastCalledWith(2);
        expect(getAll).toHaveBeenCalledTimes(3);
        expect(rows(fixture)).toHaveLength(4);
      });

      it('falls back on the last page that exists when the deleted game was alone on the last one', async () => {
        const fixture = renderWithHub(21);
        await fixture.whenStable();
        element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
        await fixture.whenStable();
        expect(rows(fixture)).toHaveLength(1);

        await clickDelete(fixture);

        expect(getAll.mock.calls.map(([page]) => page)).toEqual([1, 2, 2, 1]);
        expect(rows(fixture)).toHaveLength(20);
        expect(element(fixture).querySelector('app-paginator')).toBeNull();
      });

      it('reloads the page that is shown, not the one that was asked for before the fall back, at the next deletion', async () => {
        const fixture = renderWithHub(22);
        await fixture.whenStable();
        element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
        await fixture.whenStable();
        await clickDelete(fixture);
        await clickDelete(fixture);
        expect(getAll.mock.calls.map(([page]) => page)).toEqual([1, 2, 2, 2, 1]);

        await clickDelete(fixture);

        expect(getAll.mock.calls.map(([page]) => page)).toEqual([1, 2, 2, 2, 1, 1]);
      });

      it('shows "Aucune partie" when the deleted game was the only one', async () => {
        const fixture = renderWithHub(1);
        await fixture.whenStable();

        await clickDelete(fixture);

        expect(getAll.mock.calls.map(([page]) => page)).toEqual([1, 1]);
        expect(element(fixture).querySelector('[data-testid="games-empty"]')).not.toBeNull();
      });
    });

    it('says "Partie supprimée" in a success toast of 4 seconds and stays on the list, without a dashboard detour (006 CA-9)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'OPEN' })])), of(quizzes));
      ask.mockResolvedValue(true);
      deleteGame.mockResolvedValue(undefined);
      await fixture.whenStable();

      await clickDelete(fixture);

      expect(TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration })))
        .toEqual([{ message: 'Partie supprimée', type: 'success', duration: 4000 }]);
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it.each([
      { cause: 'the game is gone (404)', failure: () => Promise.reject(new HttpErrorResponse({ status: 404 })) },
      { cause: 'the hub fails (500)', failure: () => Promise.reject(new HttpErrorResponse({ status: 500 })) },
      { cause: 'the network is down', failure: () => Promise.reject(new Error('offline')) },
    ])('warns with "La partie n\'a pas pu être supprimée" and changes nothing when $cause', async ({ failure }) => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'OPEN' })])), of(quizzes));
      ask.mockResolvedValue(true);
      deleteGame.mockImplementation(failure);
      gameInMemory.set({ gameId: 'game-1' });
      await fixture.whenStable();

      await clickDelete(fixture);

      expect(TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration })))
        .toEqual([{ message: 'La partie n\'a pas pu être supprimée', type: 'error', duration: 4000 }]);
      expect(getAll).toHaveBeenCalledTimes(1);
      expect(rows(fixture)).toHaveLength(1);
      expect(reset).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('empties the piloting state when the deleted game is the one in memory, since the hub forgets it with the game (decision #184)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'QUESTION_OPEN' })])), of(quizzes));
      ask.mockResolvedValue(true);
      deleteGame.mockResolvedValue(undefined);
      gameInMemory.set({ gameId: 'game-1' });
      await fixture.whenStable();

      await clickDelete(fixture);

      expect(reset).toHaveBeenCalledOnce();
    });

    it.each([
      { memory: 'another game', gameId: 'game-2' },
      { memory: 'no game', gameId: null },
    ])('leaves the piloting state alone when $memory is in memory: only the game of the list is deleted (decision #184)', async ({ gameId }) => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'OPEN' })])), of(quizzes));
      ask.mockResolvedValue(true);
      deleteGame.mockResolvedValue(undefined);
      gameInMemory.set({ gameId });
      await fixture.whenStable();

      await clickDelete(fixture);

      expect(deleteGame).toHaveBeenCalledExactlyOnceWith('game-1');
      expect(reset).not.toHaveBeenCalled();
    });

    it('changes nothing when the confirmation is refused: no request, no reload, no toast, no navigation', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'OPEN' })])), of(quizzes));
      ask.mockResolvedValue(false);
      await fixture.whenStable();

      await clickDelete(fixture);

      expect(deleteGame).not.toHaveBeenCalled();
      expect(getAll).toHaveBeenCalledTimes(1);
      expect(rows(fixture)).toHaveLength(1);
      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/');
    });
  });

  describe('the view button', () => {
    const viewButtons = (fixture: ComponentFixture<GameList>) =>
      rows(fixture).map(row => row.querySelector('[data-testid="game-view"]'));

    it('is offered on a pending game, reads "Voir", and sits under an "Actions" column', async () => {
      const fixture = render(of(pageOf([game({ status: 'PENDING' })])), of(quizzes));

      await fixture.whenStable();

      expect(viewButtons(fixture)[0]?.textContent?.trim()).toBe('Voir');
      expect(element(fixture).querySelector('th:last-child')?.textContent?.trim()).toBe('Actions');
    });

    it('is offered on an open game, between two questions or before the first, with the secondary look of the pending one (006 CA-6, decision #306)', async () => {
      const fixture = render(of(pageOf([game({ status: 'OPEN' })])), of(quizzes));

      await fixture.whenStable();

      expect(viewButtons(fixture)[0]?.textContent?.trim()).toBe('Voir');
      expect(viewButtons(fixture)[0]?.classList).toContain('btn-secondary');
    });

    it.each<GameStatus>(['QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
      'is not offered on a %s game: a game in a question only has "Supprimer" (decisions #184, #185 and #306)', async status => {
        const fixture = render(of(pageOf([game({ status })])), of(quizzes));

        await fixture.whenStable();

        expect(viewButtons(fixture)).toEqual([null]);
      });

    it('is offered on a game in error, and opens its partial results from its address on a click, reading nothing by REST (006 CA-4, hub decision #297)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-9', status: 'IN_ERROR' })])), of(quizzes));
      await fixture.whenStable();

      expect(viewButtons(fixture)[0]?.textContent?.trim()).toBe('Voir');
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="game-view"]')?.click();
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/games/game-9/results');
      expect(getById).not.toHaveBeenCalled();
    });

    it('opens the results of a completed game from its address on a click, reading nothing by REST (006 CA-4)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-9', status: 'COMPLETED' })])), of(quizzes));
      await fixture.whenStable();

      element(fixture).querySelector<HTMLButtonElement>('[data-testid="game-view"]')?.click();
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/games/game-9/results');
      expect(getById).not.toHaveBeenCalled();
    });

    describe('a click', () => {
      const pending = { id: 'game-1', quizId: 'quiz-1', status: 'PENDING' as const, participants: [{ order: 1, name: 'Alice' }, { order: 2, name: 'Bob' }] };
      const clickView = async (fixture: ComponentFixture<GameList>) => {
        element(fixture).querySelector<HTMLButtonElement>('[data-testid="game-view"]')?.click();
        await fixture.whenStable();
      };

      it('reads the game, hydrates the state with it, then opens the lobby (006 CA-5)', async () => {
        const calls: string[] = [];
        const fixture = render(of(pageOf([game({ id: 'game-1', status: 'PENDING' })])), of(quizzes));
        getById.mockImplementation(async () => { calls.push('read'); return pending; });
        initFromGame.mockImplementation(() => { calls.push(`hydrate:${TestBed.inject(Router).url}`); });
        await fixture.whenStable();

        await clickView(fixture);

        expect(getById).toHaveBeenCalledExactlyOnceWith('game-1');
        expect(initFromGame).toHaveBeenCalledExactlyOnceWith(pending);
        expect(calls).toEqual(['read', 'hydrate:/']);
        expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
      });

      it.each([
        { cause: 'the game is gone (404)', failure: () => Promise.reject(new HttpErrorResponse({ status: 404 })) },
        { cause: 'the hub fails (500)', failure: () => Promise.reject(new HttpErrorResponse({ status: 500 })) },
        { cause: 'the network is down', failure: () => Promise.reject(new Error('offline')) },
      ])('warns with "La partie n\'a pas pu être ouverte" and changes nothing when $cause (H9)', async ({ failure }) => {
        const fixture = render(of(pageOf([game({ id: 'game-1', status: 'PENDING' })])), of(quizzes));
        getById.mockImplementation(failure);
        await fixture.whenStable();

        await clickView(fixture);

        const toasts = TestBed.inject(ToastService).notifications();
        expect(toasts.map(({ message, type, duration }) => ({ message, type, duration })))
          .toEqual([{ message: 'La partie n\'a pas pu être ouverte', type: 'error', duration: 4000 }]);
        expect(initFromGame).not.toHaveBeenCalled();
        expect(TestBed.inject(Router).url).toBe('/');
        expect(getAll).toHaveBeenCalledTimes(1);
        expect(rows(fixture)).toHaveLength(1);
        expect(viewButtons(fixture)).not.toEqual([null]);
      });

      it.each<GameStatus>(['OPEN', 'QUESTION_OPEN', 'COMPLETED', 'IN_ERROR'])(
        'gives the same warning and hydrates nothing when the hub now reads the game %s, not pending', async status => {
          const fixture = render(of(pageOf([game({ id: 'game-1', status: 'PENDING' })])), of(quizzes));
          getById.mockResolvedValue({ ...pending, status });
          await fixture.whenStable();

          await clickView(fixture);

          expect(TestBed.inject(ToastService).notifications().map(({ message, type }) => ({ message, type })))
            .toEqual([{ message: 'La partie n\'a pas pu être ouverte', type: 'error' }]);
          expect(initFromGame).not.toHaveBeenCalled();
          expect(TestBed.inject(Router).url).toBe('/');
          expect(getAll).toHaveBeenCalledTimes(1);
        });
    });

    it('resumes an open game from the hub and opens the pilot screen, through the rule written once (006 CA-6, decision #306)', async () => {
      const fixture = render(of(pageOf([game({ id: 'game-1', status: 'OPEN' })])), of(quizzes));
      resumeOpenGame.mockResolvedValue(true);
      await fixture.whenStable();

      element(fixture).querySelector<HTMLButtonElement>('[data-testid="game-view"]')?.click();
      await fixture.whenStable();

      expect(resumeOpenGame).toHaveBeenCalledExactlyOnceWith('game-1');
      expect(getById).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });
  });
});
