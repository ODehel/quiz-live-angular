import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { ToastService } from '../../core/toast/toast.service';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { GameListPage, GameService } from '../../core/games/game.service';
import { PagedResponse, Quiz, QuizService } from '../../core/quizzes/quiz.service';
import { QuizList } from './quiz-list';

describe('QuizList', () => {
  // Le hub rend toujours les cinq niveaux, vides compris (hub US-008 CA-19).
  const emptyLevels = Object.fromEntries(['1', '2', '3', '4', '5'].map(level => [level, { MCQ: 0, SPEED: 0 }]));
  const geography: Quiz = {
    id: 'quiz-1', name: 'Géographie', created_at: '2026-11-01T10:00:00.000Z', last_updated_at: null,
    question_summary: { total: 12, by_level: emptyLevels },
  };
  const cinema: Quiz = {
    id: 'quiz-2', name: 'Cinéma', created_at: '2026-11-02T10:00:00.000Z', last_updated_at: null,
    question_summary: { total: 1, by_level: emptyLevels },
  };

  const pageOf = (
    quizzes: Quiz[],
    total = quizzes.length,
    { page = 1, totalPages = 1 } = {},
  ): PagedResponse<Quiz> => ({ data: quizzes, page, limit: 20, total, total_pages: totalPages });

  const gamesOf = (quizIds: string[]): GameListPage => ({
    games: quizIds.map((quizId, index) => ({
      id: `game-${index}`, quizId, quizName: 'Cinéma', status: 'COMPLETED', createdAt: '2026-11-03T10:00:00.000Z', participantCount: 2,
    })),
    page: 1, total: quizIds.length, totalPages: 1,
  });

  let getAll: ReturnType<typeof vi.fn>;
  let deleteQuiz: ReturnType<typeof vi.fn>;
  let getGames: ReturnType<typeof vi.fn>;
  let ask: ReturnType<typeof vi.fn<ConfirmationService['ask']>>;

  // Les jours sont ceux du navigateur : « maintenant » et les dates du hub sont donnés en heure locale.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 6, 15, 30));
  });
  afterEach(() => vi.useRealTimers());

  const render = (answer: Observable<PagedResponse<Quiz>> | ((page: number) => Observable<PagedResponse<Quiz>>)) => {
    getAll = vi.fn(typeof answer === 'function' ? ({ page }: { page: number }) => answer(page) : () => answer);
    deleteQuiz = vi.fn();
    getGames = vi.fn(() => of(gamesOf([])));
    ask = vi.fn<ConfirmationService['ask']>(() => new Promise<boolean>(() => undefined));
    TestBed.configureTestingModule({
      providers: [
        { provide: QuizService, useValue: { getAll, delete: deleteQuiz } },
        { provide: GameService, useValue: { getAll: getGames } },
        { provide: ConfirmationService, useValue: { ask } },
      ],
    });
    stubIconIn(QuizList);
    return TestBed.createComponent(QuizList);
  };

  const element = (fixture: ComponentFixture<QuizList>) => fixture.nativeElement as HTMLElement;
  const cards = (fixture: ComponentFixture<QuizList>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="quiz-card"]'));
  const textIn = (card: Element, testId: string) =>
    card.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  it('is titled "Quiz"', async () => {
    const fixture = render(of(pageOf([geography])));

    await fixture.whenStable();

    expect(element(fixture).querySelector('[data-testid="quizzes-title"]')?.textContent?.trim()).toBe('Quiz');
  });

  describe('new quiz button (US-ANG-004 CA-9)', () => {
    const button = (fixture: ComponentFixture<QuizList>) =>
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="new-quiz-button"]');

    it('is there from the start, before the hub has answered, and reads "Nouveau quiz"', async () => {
      const fixture = render(new Subject<PagedResponse<Quiz>>());

      await fixture.whenStable();

      expect(button(fixture)?.textContent?.trim()).toBe('Nouveau quiz');
    });

    it('opens the creation form when clicked', async () => {
      const fixture = render(of(pageOf([geography])));
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      await fixture.whenStable();

      button(fixture)?.click();

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/quizzes/new']);
    });
  });

  describe('edit pencil (US-ANG-004 CA-8)', () => {
    const pencils = (fixture: ComponentFixture<QuizList>) =>
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="quiz-edit"]'));

    it('is on every card, as a button named "Modifier le quiz", with a pencil icon', async () => {
      const fixture = render(of(pageOf([geography, cinema])));

      await fixture.whenStable();

      expect(pencils(fixture).length).toBe(2);
      expect(pencils(fixture).map(button => button.getAttribute('aria-label'))).toEqual(['Modifier le quiz', 'Modifier le quiz']);
      expect(pencils(fixture)[0].querySelector('app-icon')?.getAttribute('name')).toBe('pencil');
    });

    it('opens the edit form of its own quiz, whichever card it is on', async () => {
      const fixture = render(of(pageOf([geography, cinema])));
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      await fixture.whenStable();

      pencils(fixture)[1].click();

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/quizzes', 'quiz-2']);
    });
  });

  describe('delete trash (US-ANG-004 CA-10)', () => {
    const trashes = (fixture: ComponentFixture<QuizList>) =>
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="quiz-delete"]'));

    it('is on every card, as a button named "Supprimer le quiz", with a trash icon', async () => {
      const fixture = render(of(pageOf([geography, cinema])));

      await fixture.whenStable();

      expect(trashes(fixture).length).toBe(2);
      expect(trashes(fixture).map(button => button.getAttribute('aria-label'))).toEqual(['Supprimer le quiz', 'Supprimer le quiz']);
      expect(trashes(fixture)[0].querySelector('app-icon')?.getAttribute('name')).toBe('trash-2');
    });

    describe('a click on it', () => {
      const clickTrash = async (fixture: ComponentFixture<QuizList>, index = 0) => {
        trashes(fixture)[index].click();
        await fixture.whenStable();
      };
      const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration }));

      it('reads one page of 100 games, then asks for a destructive confirmation that names the quiz and has no game to count (CA-10, CA-11)', async () => {
        const fixture = render(of(pageOf([geography, cinema])));
        await fixture.whenStable();

        await clickTrash(fixture, 1);

        expect(getGames).toHaveBeenCalledExactlyOnceWith(1, 100);
        expect(ask).toHaveBeenCalledExactlyOnceWith({
          title: 'Supprimer le quiz ?',
          message: 'Le quiz « Cinéma » sera supprimé.',
          confirmLabel: 'Supprimer',
          cancelLabel: 'Annuler',
          variant: 'destructive',
        });
        expect(deleteQuiz).not.toHaveBeenCalled();
      });

      it.each([
        { games: ['quiz-2'], title: 'Supprimer le quiz et sa partie terminée ?' },
        { games: ['quiz-2', 'quiz-2'], title: 'Supprimer le quiz et ses 2 parties terminées ?' },
        { games: ['quiz-1', 'quiz-2', 'quiz-3', 'quiz-2', 'quiz-2'], title: 'Supprimer le quiz et ses 3 parties terminées ?' },
      ])('counts only the games of the clicked quiz: $title (CA-11)', async ({ games, title }) => {
        const fixture = render(of(pageOf([geography, cinema])));
        getGames.mockReturnValue(of(gamesOf(games)));
        await fixture.whenStable();

        await clickTrash(fixture, 1);

        expect(ask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title }));
      });

      it('counts an active game of the quiz too: the hub refuses it afterwards (CA-11, choice of the agent)', async () => {
        const fixture = render(of(pageOf([cinema])));
        getGames.mockReturnValue(of({ ...gamesOf(['quiz-2']), games: [{ ...gamesOf(['quiz-2']).games[0], status: 'OPEN' as const }] }));
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(ask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: 'Supprimer le quiz et sa partie terminée ?' }));
      });

      it.each([
        { cause: 'the hub fails (500)', failure: () => throwError(() => new HttpErrorResponse({ status: 500 })) },
        { cause: 'the network is down', failure: () => throwError(() => new Error('offline')) },
      ])('warns with "Le quiz n\'a pas pu être supprimé", opens no dialog and deletes nothing when the games cannot be read: $cause (CA-11, choice of the agent)', async ({ failure }) => {
        const fixture = render(of(pageOf([geography])));
        getGames.mockImplementation(failure);
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(toasts()).toEqual([{ message: 'Le quiz n\'a pas pu être supprimé', type: 'error', duration: 4000 }]);
        expect(ask).not.toHaveBeenCalled();
        expect(deleteQuiz).not.toHaveBeenCalled();
        expect(getAll).toHaveBeenCalledTimes(1);
      });

      it('deletes the quiz of the clicked card once the confirmation is accepted (CA-11)', async () => {
        const fixture = render(of(pageOf([geography, cinema])));
        ask.mockResolvedValue(true);
        deleteQuiz.mockResolvedValue(undefined);
        await fixture.whenStable();

        await clickTrash(fixture, 1);

        expect(deleteQuiz).toHaveBeenCalledExactlyOnceWith('quiz-2');
      });

      it.each([
        { cause: 'the quiz is gone (404)', failure: () => Promise.reject(new HttpErrorResponse({ status: 404, error: { status: 404, error: 'QUIZ_NOT_FOUND', message: 'x' } })) },
        { cause: 'the hub fails (500)', failure: () => Promise.reject(new HttpErrorResponse({ status: 500 })) },
        { cause: 'another refusal (403)', failure: () => Promise.reject(new HttpErrorResponse({ status: 403, error: { status: 403, error: 'OTHER', message: 'x' } })) },
        { cause: 'the network is down', failure: () => Promise.reject(new Error('offline')) },
      ])('warns with "Le quiz n\'a pas pu être supprimé" and reloads nothing when $cause (CA-12)', async ({ failure }) => {
        const fixture = render(of(pageOf([geography])));
        ask.mockResolvedValue(true);
        deleteQuiz.mockImplementation(failure);
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(toasts()).toEqual([{ message: 'Le quiz n\'a pas pu être supprimé', type: 'error', duration: 4000 }]);
        expect(getAll).toHaveBeenCalledTimes(1);
        expect(cards(fixture)).toHaveLength(1);
      });

      it('explains the QUIZ_IN_USE refusal (403) in an error toast of 4 seconds, and reloads nothing (CA-12)', async () => {
        const fixture = render(of(pageOf([geography])));
        ask.mockResolvedValue(true);
        deleteQuiz.mockRejectedValue(new HttpErrorResponse({ status: 403, error: { status: 403, error: 'QUIZ_IN_USE', message: 'x' } }));
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(toasts()).toEqual([{ message: 'Ce quiz est utilisé par une partie active', type: 'error', duration: 4000 }]);
        expect(getAll).toHaveBeenCalledTimes(1);
        expect(cards(fixture)).toHaveLength(1);
      });

      describe('once the hub has deleted the quiz', () => {
        // Un hub doublé : `delete` retire le quiz, `getAll` rend les restants, vingt par page.
        const renderWithHub = (initial: Quiz[]) => {
          let remaining = initial;
          const fixture = render((page: number) => of(pageOf(
            remaining.slice((page - 1) * 20, page * 20), remaining.length, { page, totalPages: Math.ceil(remaining.length / 20) },
          )));
          deleteQuiz.mockImplementation(async (id: string) => { remaining = remaining.filter(candidate => candidate.id !== id); });
          ask.mockResolvedValue(true);
          return fixture;
        };
        const quizzesOf = (count: number) => Array.from({ length: count }, (_, index) => ({ ...cinema, id: `quiz-${index}`, name: `Quiz ${index}` }));
        const goToNextPage = async (fixture: ComponentFixture<QuizList>) => {
          element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
          await fixture.whenStable();
        };

        it('says "Quiz supprimé" in a toast of 4 seconds', async () => {
          const fixture = renderWithHub(quizzesOf(2));
          await fixture.whenStable();

          await clickTrash(fixture);

          expect(toasts()).toEqual([{ message: 'Quiz supprimé', type: 'success', duration: 4000 }]);
        });

        it('reloads the page that is shown, not the first one, and drops the card (CA-11)', async () => {
          const fixture = renderWithHub(quizzesOf(25));
          await fixture.whenStable();
          await goToNextPage(fixture);

          await clickTrash(fixture);

          expect(getAll).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
          expect(getAll).toHaveBeenCalledTimes(3);
          expect(cards(fixture)).toHaveLength(4);
        });

        it('falls back on the last page that exists when the deleted quiz was alone on the last one (CA-11)', async () => {
          const fixture = renderWithHub(quizzesOf(21));
          await fixture.whenStable();
          await goToNextPage(fixture);

          await clickTrash(fixture);

          expect(cards(fixture)).toHaveLength(20);
          expect(element(fixture).querySelector('[data-testid="quiz-total"]')?.textContent?.trim()).toBe('20 au total');
        });

        it('falls back on the last page that exists, which is not the first one, when the last page empties (CA-11)', async () => {
          const fixture = renderWithHub(quizzesOf(41));
          await fixture.whenStable();
          await goToNextPage(fixture);
          await goToNextPage(fixture);

          await clickTrash(fixture);

          expect(getAll).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
          expect(cards(fixture)).toHaveLength(20);
          expect(element(fixture).querySelector('[data-testid="quiz-total"]')?.textContent?.trim()).toBe('40 au total');
        });

        it('looks for no other page when a plain page load lands past the end: the fall-back belongs to a deletion only (CA-7)', async () => {
          const fixture = render(of(pageOf([], 25, { page: 3, totalPages: 2 })));

          await fixture.whenStable();

          expect(getAll).toHaveBeenCalledTimes(1);
        });

        it('does not load page 0 when the deletion empties the whole list (CA-11, CA-13)', async () => {
          const fixture = renderWithHub(quizzesOf(1));
          await fixture.whenStable();

          await clickTrash(fixture);

          expect(getAll).not.toHaveBeenCalledWith({ page: 0, limit: 20 });
          expect(getAll).toHaveBeenCalledTimes(2);
          expect(cards(fixture)).toHaveLength(0);
          expect(element(fixture).querySelector('[data-testid="quizzes-empty"]')).not.toBeNull();
        });

        it('reloads the page only once, without a fall-back load, when it still has quizzes (CA-11)', async () => {
          const fixture = renderWithHub(quizzesOf(25));
          await fixture.whenStable();
          await clickTrash(fixture);

          expect(getAll).toHaveBeenCalledTimes(2);
          expect(getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20 });
        });
      });

      it('does nothing when the deletion is cancelled: no request, no reload, no toast (CA-10)', async () => {
        const fixture = render(of(pageOf([geography])));
        ask.mockResolvedValue(false);
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(deleteQuiz).not.toHaveBeenCalled();
        expect(getAll).toHaveBeenCalledTimes(1);
        expect(toasts()).toEqual([]);
      });
    });
  });

  describe('loading (CA-1)', () => {
    it('asks the hub for the first page of 20 quizzes, once', async () => {
      const fixture = render(of(pageOf([geography])));

      await fixture.whenStable();

      expect(getAll).toHaveBeenCalledExactlyOnceWith({ page: 1, limit: 20 });
    });
  });

  it('shows "Chargement..." until the page has arrived, and neither cards nor the empty message meanwhile (CA-16)', async () => {
    const answer = new Subject<PagedResponse<Quiz>>();
    const fixture = render(answer);
    await fixture.whenStable();

    expect(textIn(element(fixture), 'quizzes-loading')).toBe('Chargement...');
    expect(cards(fixture)).toHaveLength(0);
    expect(element(fixture).querySelector('[data-testid="quizzes-empty"]')).toBeNull();

    answer.next(pageOf([geography]));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(element(fixture).querySelector('[data-testid="quizzes-loading"]')).toBeNull();
    expect(cards(fixture)).toHaveLength(1);
  });

  describe('total (CA-4)', () => {
    it('shows the total of the hub, not the number of cards of the page', async () => {
      const fixture = render(of(pageOf([geography], 41, { totalPages: 3 })));

      await fixture.whenStable();

      expect(textIn(element(fixture), 'quiz-total')).toBe('41 au total');
    });

    it('is left out while nothing has arrived', async () => {
      const fixture = render(new Subject<PagedResponse<Quiz>>());

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="quiz-total"]')).toBeNull();
    });
  });

  describe('search by name (CA-5, CA-6)', () => {
    const DEBOUNCE_MS = 300;
    const input = (fixture: ComponentFixture<QuizList>) =>
      element(fixture).querySelector<HTMLInputElement>('[data-testid="quiz-search"]') as HTMLInputElement;
    const reset = (fixture: ComponentFixture<QuizList>) =>
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="quiz-search-reset"]') as HTMLButtonElement;
    const type = (fixture: ComponentFixture<QuizList>, text: string) => {
      input(fixture).value = text;
      input(fixture).dispatchEvent(new Event('input'));
    };
    // Le temps passe, puis les effets (le rechargement de pagedLoading) et leurs réponses sont rendus.
    const settle = async (fixture: ComponentFixture<QuizList>, ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };
    const lastCall = () => getAll.mock.calls.at(-1)?.[0] as { page: number; name?: string };

    const renderWithTimers = async (answer: Parameters<typeof render>[0] = of(pageOf([geography, cinema]))) => {
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      vi.setSystemTime(new Date(2026, 11, 6, 15, 30));
      const fixture = render(answer);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      return fixture;
    };

    it('has a search field with the placeholder of the mockup', async () => {
      const fixture = render(of(pageOf([geography])));
      await fixture.whenStable();

      expect(input(fixture).placeholder).toBe('Rechercher un quiz...');
      expect(input(fixture).getAttribute('aria-label')).toBe('Rechercher un quiz');
    });

    it('loads without any name at first', async () => {
      await renderWithTimers();

      expect(lastCall().name).toBeUndefined();
    });

    it('asks the hub for the typed name once the typing has paused for 300 ms, not before', async () => {
      const fixture = await renderWithTimers();
      const callsBefore = getAll.mock.calls.length;

      type(fixture, 'Géo');
      await settle(fixture, DEBOUNCE_MS - 1);
      expect(getAll.mock.calls.length).toBe(callsBefore);
      await settle(fixture, 1);

      expect(getAll.mock.calls.length).toBe(callsBefore + 1);
      expect(lastCall()).toMatchObject({ page: 1, name: 'Géo' });
    });

    it('asks only once for a burst of keystrokes, with the last text', async () => {
      const fixture = await renderWithTimers();
      const callsBefore = getAll.mock.calls.length;

      type(fixture, 'G');
      await settle(fixture, 100);
      type(fixture, 'Gé');
      await settle(fixture, 100);
      type(fixture, 'Géo');
      await settle(fixture, DEBOUNCE_MS);

      expect(getAll.mock.calls.length).toBe(callsBefore + 1);
      expect(lastCall().name).toBe('Géo');
    });

    it('sends the text without the blanks around it, and does not ask again for the same trimmed text', async () => {
      const fixture = await renderWithTimers();

      type(fixture, ' Géo ');
      await settle(fixture, DEBOUNCE_MS);
      const calls = getAll.mock.calls.length;
      type(fixture, 'Géo');
      await settle(fixture, DEBOUNCE_MS);

      expect(getAll.mock.calls.at(-1)?.[0]).toMatchObject({ name: 'Géo' });
      expect(getAll.mock.calls.length).toBe(calls);
    });

    it('goes back to the first page when the text changes', async () => {
      const fixture = await renderWithTimers(page => of(pageOf([geography], 22, { page, totalPages: 2 })));
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
      await settle(fixture, 0);
      expect(lastCall().page).toBe(2);

      type(fixture, 'Géo');
      await settle(fixture, DEBOUNCE_MS);

      expect(lastCall()).toMatchObject({ page: 1, name: 'Géo' });
    });

    it('keeps the typed name when changing page', async () => {
      const fixture = await renderWithTimers(page => of(pageOf([geography], 22, { page, totalPages: 2 })));
      type(fixture, 'Géo');
      await settle(fixture, DEBOUNCE_MS);

      element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
      await settle(fixture, 0);

      expect(lastCall()).toMatchObject({ page: 2, name: 'Géo' });
    });

    it('empties the field and asks again without any name at once when "Réinitialiser" is clicked', async () => {
      const fixture = await renderWithTimers();
      type(fixture, 'Géo');
      await settle(fixture, DEBOUNCE_MS);
      const calls = getAll.mock.calls.length;

      reset(fixture).click();
      await settle(fixture, 0);

      expect(input(fixture).value).toBe('');
      expect(getAll.mock.calls.length).toBe(calls + 1);
      expect(lastCall().name).toBeUndefined();
    });

    it('is not undone by a keystroke still waiting when "Réinitialiser" is clicked', async () => {
      const fixture = await renderWithTimers();
      type(fixture, 'Géo');

      reset(fixture).click();
      await settle(fixture, DEBOUNCE_MS * 2);

      expect(getAll.mock.calls.some(([filters]) => (filters as { name?: string }).name === 'Géo')).toBe(false);
      expect(lastCall().name).toBeUndefined();
    });

    it('asks again at every click on "Réinitialiser", even with nothing to empty (CA-6)', async () => {
      const fixture = await renderWithTimers();
      const calls = getAll.mock.calls.length;

      reset(fixture).click();
      await settle(fixture, 0);

      expect(getAll.mock.calls.length).toBe(calls + 1);
    });

    it('does not say that nothing matches a search that is still waiting for its answer', async () => {
      const answers = new Subject<PagedResponse<Quiz>>();
      const fixture = await renderWithTimers(page => page === 1 && getAll.mock.calls.length > 1 ? answers : of(pageOf([], 0, { totalPages: 0 })));
      type(fixture, 'zzz');
      await settle(fixture, DEBOUNCE_MS);

      expect(textIn(element(fixture), 'quizzes-empty')).toBe('Aucun quiz');
    });

    it('does not ask for a text made of blanks only', async () => {
      const fixture = await renderWithTimers();
      const calls = getAll.mock.calls.length;

      type(fixture, '   ');
      await settle(fixture, DEBOUNCE_MS);

      expect(getAll.mock.calls.length).toBe(calls);
    });

    it('says that nothing matches the search, and not "Aucun quiz", when a search finds nothing', async () => {
      const fixture = await renderWithTimers(of(pageOf([], 0, { totalPages: 0 })));
      type(fixture, 'zzz');
      await settle(fixture, DEBOUNCE_MS);

      expect(textIn(element(fixture), 'quizzes-empty')).toBe('Aucun quiz ne correspond à cette recherche.');
    });
  });

  describe('empty state (CA-13)', () => {
    it('says "Aucun quiz", without any card, the button "Nouveau quiz" being the only way out', async () => {
      const fixture = render(of(pageOf([], 0, { totalPages: 0 })));

      await fixture.whenStable();

      expect(textIn(element(fixture), 'quizzes-empty')).toBe('Aucun quiz');
      expect(cards(fixture)).toHaveLength(0);
      expect(Array.from(element(fixture).querySelectorAll('button')).map(button => button.dataset['testid'])).toEqual(['new-quiz-button', 'quiz-search-reset']);
    });

    it('is not said for an empty page past the last one: the hub still counts quizzes (choice of the agent)', async () => {
      const fixture = render(of(pageOf([], 3, { page: 5, totalPages: 1 })));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="quizzes-empty"]')).toBeNull();
      expect(textIn(element(fixture), 'quiz-total')).toBe('3 au total');
    });

    it('is not said when the hub has quizzes', async () => {
      const fixture = render(of(pageOf([geography])));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="quizzes-empty"]')).toBeNull();
    });
  });

  describe('cards (CA-2)', () => {
    it('shows one card per quiz, in the order of the hub, with its name', async () => {
      const fixture = render(of(pageOf([cinema, geography])));

      await fixture.whenStable();

      expect(cards(fixture).map(card => textIn(card, 'quiz-name'))).toEqual(['Cinéma', 'Géographie']);
    });

    it.each([
      [12, '12 questions'],
      [2, '2 questions'],
      [1, '1 question'],
      [0, '0 question'],
    ])('shows the number of questions of a quiz that has %i of them as "%s"', async (total, expected) => {
      const fixture = render(of(pageOf([{ ...geography, question_summary: { total, by_level: emptyLevels } }])));

      await fixture.whenStable();

      expect(textIn(cards(fixture)[0], 'quiz-questions')).toBe(expected);
    });
  });

  describe('questions by level (US-ANG-004 CA-3)', () => {
    type Counts = { MCQ: number; SPEED: number };
    const quizWith = (levels: Partial<Record<1 | 2 | 3 | 4 | 5, Partial<Counts>>>, total = 12): Quiz => {
      const by_level = Object.fromEntries(Object.entries(emptyLevels).map(([level, counts]) => [level, { ...counts, ...levels[Number(level) as 1] }]));
      const question_summary = { total, by_level };
      return { ...geography, question_summary };
    };
    const badges = (fixture: ComponentFixture<QuizList>) =>
      Array.from(cards(fixture)[0].querySelectorAll<HTMLElement>('[data-testid="quiz-level"]'));

    it('shows a badge "N2 · 3 MCQ · 1 SPEED" for a level that has both types', async () => {
      const fixture = render(of(pageOf([quizWith({ 2: { MCQ: 3, SPEED: 1 } })])));

      await fixture.whenStable();

      expect(badges(fixture).map(badge => badge.textContent?.trim())).toEqual(['N2 · 3 MCQ · 1 SPEED']);
    });

    it.each([
      ['MCQ only', { MCQ: 4 }, 'N1 · 4 MCQ'],
      ['SPEED only', { SPEED: 2 }, 'N1 · 2 SPEED'],
    ])('names only the type that has questions at a level with %s', async (_case, counts, expected) => {
      const fixture = render(of(pageOf([quizWith({ 1: counts })])));

      await fixture.whenStable();

      expect(badges(fixture).map(badge => badge.textContent?.trim())).toEqual([expected]);
    });

    it('shows the non-empty levels in ascending order and skips the empty ones', async () => {
      const fixture = render(of(pageOf([quizWith({ 5: { SPEED: 1 }, 3: { MCQ: 2 }, 1: { MCQ: 1 } })])));

      await fixture.whenStable();

      expect(badges(fixture).map(badge => badge.textContent?.trim())).toEqual(['N1 · 1 MCQ', 'N3 · 2 MCQ', 'N5 · 1 SPEED']);
    });

    it('marks each badge with its level, which picks its color', async () => {
      const fixture = render(of(pageOf([quizWith({ 2: { MCQ: 1 }, 4: { MCQ: 1 } })])));

      await fixture.whenStable();

      expect(badges(fixture).map(badge => badge.dataset['level'])).toEqual(['2', '4']);
    });

    it('shows no badge for a quiz without any question, only its "0 question"', async () => {
      const fixture = render(of(pageOf([quizWith({}, 0)])));

      await fixture.whenStable();

      expect(badges(fixture)).toEqual([]);
      expect(textIn(cards(fixture)[0], 'quiz-questions')).toBe('0 question');
    });

    it('shows each quiz its own levels', async () => {
      const fixture = render(of(pageOf([quizWith({ 1: { MCQ: 1 } }), { ...quizWith({ 3: { SPEED: 2 } }), id: 'quiz-3' }])));

      await fixture.whenStable();

      const levelsOf = (card: Element) => Array.from(card.querySelectorAll('[data-testid="quiz-level"]')).map(badge => badge.textContent?.trim());
      expect(cards(fixture).map(levelsOf)).toEqual([['N1 · 1 MCQ'], ['N3 · 2 SPEED']]);
    });
  });

  describe('dates (CA-14, CA-15)', () => {
    const at = (day: number, hour = 10) => new Date(2026, 11, day, hour).toISOString();
    const dated = (created_at: string, last_updated_at: string | null): Quiz => ({ ...geography, created_at, last_updated_at });

    it.each([
      ['today', at(6), 'Créé aujourd\'hui'],
      ['yesterday', at(5), 'Créé hier'],
      ['another day', at(1), 'Créé le 01/12/2026'],
    ])('words a creation date of %s as expected', async (_day, createdAt, expected) => {
      const fixture = render(of(pageOf([dated(createdAt, null)])));

      await fixture.whenStable();

      expect(textIn(cards(fixture)[0], 'quiz-created')).toBe(expected);
    });

    it('shows no modification date when the quiz was never modified', async () => {
      const fixture = render(of(pageOf([dated(at(1), null)])));

      await fixture.whenStable();

      expect(cards(fixture)[0].querySelector('[data-testid="quiz-updated"]')).toBeNull();
    });

    it.each([
      ['today', at(6), 'Modifié aujourd\'hui'],
      ['yesterday', at(5), 'Modifié hier'],
      ['another day', at(2), 'Modifié le 02/12/2026'],
    ])('words a modification date of %s as expected, next to the creation date', async (_day, updatedAt, expected) => {
      const fixture = render(of(pageOf([dated(at(1), updatedAt)])));

      await fixture.whenStable();

      expect(textIn(cards(fixture)[0], 'quiz-updated')).toBe(expected);
      expect(textIn(cards(fixture)[0], 'quiz-created')).toBe('Créé le 01/12/2026');
    });
  });

  describe('paging (CA-7)', () => {
    const twoPages = (page: number) => of(page === 1
      ? pageOf([geography], 22, { page: 1, totalPages: 2 })
      : pageOf([cinema], 22, { page: 2, totalPages: 2 }));
    const part = (fixture: ComponentFixture<QuizList>, testId: string) =>
      element(fixture).querySelector(`[data-testid="${testId}"]`) as HTMLElement;

    it('shows the paginator, on the page and the number of pages of the hub', async () => {
      const fixture = render(twoPages);

      await fixture.whenStable();

      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 2');
    });

    it.each([
      ['everything fits on one page', pageOf([geography], 1, { totalPages: 1 })],
      ['the hub has no quiz', pageOf([], 0, { totalPages: 0 })],
    ])('leaves the paginator out when %s', async (_case, answer) => {
      const fixture = render(of(answer));

      await fixture.whenStable();

      expect(element(fixture).querySelector('app-paginator')).toBeNull();
    });

    it('loads and shows the next page on "Suivant", then the previous one on "Précédent"', async () => {
      const fixture = render(twoPages);
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(getAll).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
      expect(cards(fixture).map(card => textIn(card, 'quiz-name'))).toEqual(['Cinéma']);
      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 2 sur 2');

      part(fixture, 'paginator-previous').click();
      await fixture.whenStable();

      expect(getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20 });
      expect(cards(fixture).map(card => textIn(card, 'quiz-name'))).toEqual(['Géographie']);
    });

    it('keeps the page in view while the next one is loading', async () => {
      const second = new Subject<PagedResponse<Quiz>>();
      const fixture = render(page => (page === 1 ? twoPages(1) : second));
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(cards(fixture).map(card => textIn(card, 'quiz-name'))).toEqual(['Géographie']);
      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 2');
    });

    it('drops a page that was asked for, then replaced by another one, when it answers late', async () => {
      const third = new Subject<PagedResponse<Quiz>>();
      const threePages = (page: number) => (page === 3
        ? third
        : of(pageOf([page === 1 ? geography : cinema], 50, { page, totalPages: 3 })));
      const fixture = render(threePages);
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      part(fixture, 'paginator-previous').click();
      await fixture.whenStable();
      third.next(pageOf([cinema], 50, { page: 3, totalPages: 3 }));
      third.complete();
      await fixture.whenStable();

      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 3');
      expect(cards(fixture).map(card => textIn(card, 'quiz-name'))).toEqual(['Géographie']);
    });
  });

  describe('load failure (CA-18)', () => {
    const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration }));
    const failure = () => throwError(() => new Error('offline'));
    const part = (fixture: ComponentFixture<QuizList>, testId: string) =>
      element(fixture).querySelector(`[data-testid="${testId}"]`) as HTMLElement;

    it('warns with "Erreur lors du chargement" in an error toast of 4 seconds', async () => {
      const fixture = render(failure());

      await fixture.whenStable();

      expect(toasts()).toEqual([{ message: 'Erreur lors du chargement', type: 'error', duration: 4000 }]);
    });

    it('shows neither cards, nor the empty message, nor the loading text, nor a total after a first failure', async () => {
      const fixture = render(failure());

      await fixture.whenStable();

      expect(cards(fixture)).toHaveLength(0);
      for (const testId of ['quizzes-empty', 'quizzes-loading', 'quiz-total']) {
        expect(element(fixture).querySelector(`[data-testid="${testId}"]`)).toBeNull();
      }
    });

    it('keeps the page in view when the next one fails, and asks for it again on a new click', async () => {
      let secondTries = 0;
      const fixture = render(page => {
        if (page === 1) return of(pageOf([geography], 22, { page: 1, totalPages: 2 }));
        secondTries += 1;
        return secondTries === 1 ? failure() : of(pageOf([cinema], 22, { page: 2, totalPages: 2 }));
      });
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(toasts()).toEqual([{ message: 'Erreur lors du chargement', type: 'error', duration: 4000 }]);
      expect(cards(fixture).map(card => textIn(card, 'quiz-name'))).toEqual(['Géographie']);

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(cards(fixture).map(card => textIn(card, 'quiz-name'))).toEqual(['Cinéma']);
    });

    it('does not warn when the load succeeds', async () => {
      const fixture = render(of(pageOf([geography])));

      await fixture.whenStable();

      expect(toasts()).toEqual([]);
    });
  });
});
