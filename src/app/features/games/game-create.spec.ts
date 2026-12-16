import { Component, importProvidersFrom } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { LucideAngularModule, Plus, X } from 'lucide-angular';
import { provideRouter, Router } from '@angular/router';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { TIMER } from '../../core/timer/timer';
import { ToastService } from '../../core/toast/toast.service';
import { QuizService, QuizSummary } from '../../core/quizzes/quiz.service';
import { GameCreate } from './game-create';
import { GameService } from '../../core/games/game.service';

type Game = NonNullable<Awaited<ReturnType<GameService['getLatest']>>>;

@Component({ template: '' })
class LobbyPage {}

describe('GameCreate', () => {
  const quizzes: QuizSummary[] = [
    { id: 'quiz-1', name: 'Géographie' },
    { id: 'quiz-2', name: 'Cinéma' },
  ];
  let list: ReturnType<typeof vi.fn<() => Observable<QuizSummary[]>>>;
  let create: ReturnType<typeof vi.fn<GameService['create']>>;
  let getLatest: ReturnType<typeof vi.fn<GameService['getLatest']>>;

  const render = (answer: Observable<QuizSummary[]> = of(quizzes)) => {
    list = vi.fn(() => answer);
    create = vi.fn<GameService['create']>(() => new Promise<never>(() => {}));
    getLatest = vi.fn<GameService['getLatest']>(() => Promise.resolve(null));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pilot/lobby', component: LobbyPage }]),
        importProvidersFrom(LucideAngularModule.pick({ Plus, X })),
        { provide: TIMER, useValue: { schedule: vi.fn() } },
        { provide: QuizService, useValue: { list } },
        { provide: GameService, useValue: { create, getLatest } },
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: NEVER, send: () => {} }) },
      ],
    });
    return TestBed.createComponent(GameCreate);
  };

  const element = (fixture: ComponentFixture<GameCreate>) => fixture.nativeElement as HTMLElement;
  const textOf = (fixture: ComponentFixture<GameCreate>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();
  const optionsOf = (fixture: ComponentFixture<GameCreate>) =>
    Array.from(element(fixture).querySelectorAll<HTMLOptionElement>('[data-testid="quiz-select"] option'));

  const chooseQuiz = async (fixture: ComponentFixture<GameCreate>, id: string) => {
    const select = element(fixture).querySelector<HTMLSelectElement>('[data-testid="quiz-select"]') as HTMLSelectElement;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };
  const typeName = async (fixture: ComponentFixture<GameCreate>, index: number, text: string) => {
    const input = element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="participant-input"]')[index];
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const fillForm = async (fixture: ComponentFixture<GameCreate>, quizId: string, names: string[]) => {
    await chooseQuiz(fixture, quizId);
    for (const [index, name] of names.entries()) {
      if (index > 0) {
        element(fixture).querySelector<HTMLButtonElement>('[data-testid="add-participant"]')?.click();
        await fixture.whenStable();
      }
      await typeName(fixture, index, name);
    }
  };
  const clickCreate = async (fixture: ComponentFixture<GameCreate>) => {
    createButton(fixture)?.click();
    await fixture.whenStable();
  };
  const createButton = (fixture: ComponentFixture<GameCreate>) =>
    element(fixture).querySelector<HTMLButtonElement>('[data-testid="create-game"]');

  describe('the quiz select', () => {
    it('asks the hub for the quizzes once, and offers the name of each after the placeholder', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(list).toHaveBeenCalledTimes(1);
      expect(optionsOf(fixture).map(option => option.textContent?.trim()))
        .toEqual(['— Sélectionner un quiz —', 'Géographie', 'Cinéma']);
    });

    it('does not say that no quiz is available when the hub has quizzes', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="no-quiz"]')).toBeNull();
    });

    it('shows the placeholder, which cannot be picked, until a quiz is chosen', async () => {
      const fixture = render();

      await fixture.whenStable();

      const select = element(fixture).querySelector<HTMLSelectElement>('[data-testid="quiz-select"]');
      expect(optionsOf(fixture)[0].disabled).toBe(true);
      expect(select?.selectedIndex).toBe(0);
    });
  });

  describe('when the hub has no quiz', () => {
    it('offers a link to create a quiz, to /content/quizzes/new (US-ANG-006 CA-17)', async () => {
      const fixture = render(of([]));

      await fixture.whenStable();

      const link = element(fixture).querySelector('[data-testid="no-quiz"] a');
      expect(link?.textContent?.trim()).toBe('créez d\'abord un quiz');
      expect(link?.getAttribute('href')).toBe('/content/quizzes/new');
      expect(textOf(fixture, 'no-quiz')).toBe('Aucun quiz disponible — créez d\'abord un quiz');
    });

    it('dresses the quiz select as the select field of the mockup (CA-30)', async () => {
      const fixture = render(of([]));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="quiz-select"]')?.classList).toContain('field-input');
    });

    it('groups the label "Quiz", its select and the hint under it in the same field', async () => {
      const fixture = render(of([]));

      await fixture.whenStable();

      const fieldOf = (selector: string) => element(fixture).querySelector(selector)?.closest('.field');
      const field = fieldOf('[data-testid="quiz-select"]');
      expect(field).not.toBeNull();
      expect(fieldOf('label[for="quiz-select"]')).toBe(field);
      expect(fieldOf('[data-testid="no-quiz"]')).toBe(field);
    });

    it('says the quizzes could not be loaded, under the select in its field, when the list fails to load (CA-31)', async () => {
      const fixture = render(throwError(() => new Error('hub unreachable')));

      await fixture.whenStable();

      const error = element(fixture).querySelector('[data-testid="quizzes-error"]');
      expect(error?.textContent?.trim()).toBe('Impossible de charger les quiz. Rechargez la page pour réessayer.');
      expect(error?.getAttribute('role')).toBe('alert');
      expect(error?.closest('.field')).toBe(element(fixture).querySelector('[data-testid="quiz-select"]')?.closest('.field'));
    });

    it('does not claim there is no quiz when the list fails to load, the list being unknown and not empty (CA-31)', async () => {
      const fixture = render(throwError(() => new Error('hub unreachable')));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="no-quiz"]')).toBeNull();
      expect(optionsOf(fixture).map(option => option.textContent?.trim())).toEqual(['— Sélectionner un quiz —']);
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="create-game"]')?.disabled).toBe(true);
    });

    it('shows no load error when the list loads, empty or not (CA-31)', async () => {
      for (const answer of [of(quizzes), of([])]) {
        TestBed.resetTestingModule();
        const fixture = render(answer);

        await fixture.whenStable();

        expect(element(fixture).querySelector('[data-testid="quizzes-error"]')).toBeNull();
      }
    });

    it('does not say it before the hub has answered', async () => {
      const fixture = render(NEVER);

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="no-quiz"]')).toBeNull();
    });
  });

  describe('the participants', () => {
    const inputsOf = (fixture: ComponentFixture<GameCreate>) =>
      Array.from(element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="participant-input"]'));

    const click = async (fixture: ComponentFixture<GameCreate>, testId: string, index = 0) => {
      element(fixture).querySelectorAll<HTMLButtonElement>(`[data-testid="${testId}"]`)[index].click();
      await fixture.whenStable();
    };

    const buttonOf = (fixture: ComponentFixture<GameCreate>, testId: string, index = 0) =>
      element(fixture).querySelectorAll<HTMLButtonElement>(`[data-testid="${testId}"]`)[index];

    const typeIn = async (fixture: ComponentFixture<GameCreate>, index: number, text: string) => {
      const input = inputsOf(fixture)[index];
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };

    it('starts with one empty field', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(inputsOf(fixture).map(input => input.value)).toEqual(['']);
    });

    it('counts them next to the label, out of 10', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textOf(fixture, 'participant-count')).toBe('1 / 10');
    });

    it('shows the count in a span carrying the page count pill of the lists', async () => {
      const fixture = render();

      await fixture.whenStable();

      const count = element(fixture).querySelector('[data-testid="participant-count"]');
      expect(count?.tagName).toBe('SPAN');
      expect(count?.classList.contains('page-count')).toBe(true);
    });

    it('adds an empty field at the end when "+ Ajouter" is clicked, and counts it', async () => {
      const fixture = render();

      await click(fixture, 'add-participant');

      expect(inputsOf(fixture).map(input => input.value)).toEqual(['', '']);
      expect(textOf(fixture, 'participant-count')).toBe('2 / 10');
    });

    it('removes the field whose "×" is clicked, keeps what was typed in the others, and counts again', async () => {
      const fixture = render();
      await click(fixture, 'add-participant');
      await click(fixture, 'add-participant');
      await typeIn(fixture, 0, 'Léa');
      await typeIn(fixture, 1, 'Tom');
      await typeIn(fixture, 2, 'Zoé');
      expect(element(fixture).querySelectorAll('[data-testid="remove-participant"]')).toHaveLength(3);

      await click(fixture, 'remove-participant', 0);

      expect(inputsOf(fixture).map(input => input.value)).toEqual(['Tom', 'Zoé']);
      expect(textOf(fixture, 'participant-count')).toBe('2 / 10');
    });

    it('disables "×" while a single participant is left, and enables it again with two', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(buttonOf(fixture, 'remove-participant').disabled).toBe(true);

      await click(fixture, 'add-participant');
      expect(Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="remove-participant"]')).map(button => button.disabled))
        .toEqual([false, false]);

      await click(fixture, 'remove-participant', 1);
      expect(buttonOf(fixture, 'remove-participant').disabled).toBe(true);
    });

    const errorsOf = (fixture: ComponentFixture<GameCreate>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="participant-row"]'))
        .map(row => row.querySelector('[data-testid="participant-error"]')?.textContent?.trim() ?? null);

    it('tells nothing before anyone types', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(errorsOf(fixture)).toEqual([null]);
    });

    it('tells under a field that its name is required once the name has been cleared', async () => {
      const fixture = render();
      await fixture.whenStable();
      await typeIn(fixture, 0, 'Léa');

      await typeIn(fixture, 0, '');

      expect(errorsOf(fixture)).toEqual(['Le nom est obligatoire']);
    });

    it('tells nothing under a field that nobody has typed in yet, the first one or one just added', async () => {
      const fixture = render();
      await click(fixture, 'add-participant');
      await typeIn(fixture, 0, 'Léa');
      await typeIn(fixture, 0, '');

      expect(errorsOf(fixture)).toEqual(['Le nom est obligatoire', null]);
    });

    it('tells under a field that its name is longer than 50 characters', async () => {
      const fixture = render();
      await fixture.whenStable();

      await typeIn(fixture, 0, 'a'.repeat(51));

      expect(errorsOf(fixture)).toEqual(['50 caractères maximum']);
    });

    it('tells "Ce nom est déjà utilisé" under the later of two names that differ only by their case, and under that one only', async () => {
      const fixture = render();
      await click(fixture, 'add-participant');
      await typeIn(fixture, 0, 'Léa');

      await typeIn(fixture, 1, 'léA');

      expect(errorsOf(fixture)).toEqual([null, 'Ce nom est déjà utilisé']);
    });

    describe('marking a field in error (US-ANG-006 CA-19, decision #246)', () => {
      const invalidOf = (fixture: ComponentFixture<GameCreate>) =>
        inputsOf(fixture).map(input => input.getAttribute('aria-invalid') === 'true');

      it('does not mark a field that nobody has typed in yet', async () => {
        const fixture = render();

        await fixture.whenStable();

        expect(invalidOf(fixture)).toEqual([false]);
      });

      it('marks a field as invalid once its name has been cleared', async () => {
        const fixture = render();
        await fixture.whenStable();
        await typeIn(fixture, 0, 'Léa');

        await typeIn(fixture, 0, '');

        expect(invalidOf(fixture)).toEqual([true]);
      });

      it('marks a field whose name is longer than 50 characters, and not one of exactly 50', async () => {
        const fixture = render();
        await fixture.whenStable();

        await typeIn(fixture, 0, 'a'.repeat(51));
        expect(invalidOf(fixture)).toEqual([true]);

        await typeIn(fixture, 0, 'a'.repeat(50));
        expect(invalidOf(fixture)).toEqual([false]);
      });

      it('marks only the later of two names that differ only by their case, the one carrying the message', async () => {
        const fixture = render();
        await click(fixture, 'add-participant');
        await typeIn(fixture, 0, 'Léa');

        await typeIn(fixture, 1, 'léA');

        expect(invalidOf(fixture)).toEqual([false, true]);
      });

      it('takes the mark back once the name is corrected', async () => {
        const fixture = render();
        await fixture.whenStable();
        await typeIn(fixture, 0, 'Léa');
        await typeIn(fixture, 0, '');

        await typeIn(fixture, 0, 'Tom');

        expect(invalidOf(fixture)).toEqual([false]);
      });

      it('does not mark a field just added, even next to a field in error', async () => {
        const fixture = render();
        await fixture.whenStable();
        await typeIn(fixture, 0, 'Léa');
        await typeIn(fixture, 0, '');

        await click(fixture, 'add-participant');

        expect(invalidOf(fixture)).toEqual([true, false]);
      });
    });

    it('lets "+ Ajouter" add up to the tenth field, then disables it', async () => {
      const fixture = render();
      for (let added = 1; added < 9; added++) await click(fixture, 'add-participant');
      expect(inputsOf(fixture)).toHaveLength(9);
      expect(buttonOf(fixture, 'add-participant').disabled).toBe(false);

      await click(fixture, 'add-participant');

      expect(inputsOf(fixture)).toHaveLength(10);
      expect(textOf(fixture, 'participant-count')).toBe('10 / 10');
      expect(buttonOf(fixture, 'add-participant').disabled).toBe(true);
    });
  });

  describe('the "Créer la partie" button', () => {
    it('is disabled when nothing has been chosen or typed yet', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(createButton(fixture)?.textContent?.trim()).toBe('Créer la partie');
      expect(createButton(fixture)?.disabled).toBe(true);
    });

    it('is enabled once a quiz is chosen and the participants are valid', async () => {
      const fixture = render();
      await fixture.whenStable();

      await chooseQuiz(fixture, 'quiz-2');
      await typeName(fixture, 0, 'Léa');

      expect(createButton(fixture)?.disabled).toBe(false);
    });

    it('stays disabled with valid participants but no quiz chosen', async () => {
      const fixture = render();
      await fixture.whenStable();

      await typeName(fixture, 0, 'Léa');

      expect(createButton(fixture)?.disabled).toBe(true);
    });

    it.each<[string, string[]]>([
      ['a field never typed in', []],
      ['a name of spaces only', ['   ']],
      ['a name of 51 characters', ['a'.repeat(51)]],
      ['two names that differ only by their case', ['Léa', 'léa']],
    ])('stays disabled with a quiz chosen but %s', async (_label, names) => {
      const fixture = render();
      await fixture.whenStable();
      await chooseQuiz(fixture, 'quiz-1');
      for (const [index, name] of names.entries()) {
        if (index > 0) element(fixture).querySelector<HTMLButtonElement>('[data-testid="add-participant"]')?.click();
        await fixture.whenStable();
        await typeName(fixture, index, name);
      }

      expect(createButton(fixture)?.disabled).toBe(true);
    });
  });

  describe('creating the game', () => {
    const createdGame = { id: 'game-1', quizId: 'quiz-2', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] };

    const createdWith = async (fixture: ComponentFixture<GameCreate>) => {
      create.mockResolvedValue(createdGame);
      await fixture.whenStable();
      await fillForm(fixture, 'quiz-2', ['Léa', 'Tom']);
      await clickCreate(fixture);
    };

    it('asks the hub for a game with the chosen quiz and the participants, in the order typed', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillForm(fixture, 'quiz-2', ['Léa', 'Tom']);

      await clickCreate(fixture);

      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith('quiz-2', ['Léa', 'Tom']);
    });

    const refusedWith = async (fixture: ComponentFixture<GameCreate>, status: number, code: string) => {
      create.mockRejectedValue(new HttpErrorResponse({ status, error: { status, error: code, message: 'refused' } }));
      await fixture.whenStable();
      await fillForm(fixture, 'quiz-2', ['Léa', 'Tom']);
      await clickCreate(fixture);
    };
    const toastsOf = () =>
      TestBed.inject(ToastService).notifications().map(({ message, type }) => ({ message, type }));

    it('makes the game created by the hub the game in progress, PENDING, its participants at 0 point', async () => {
      const fixture = render();

      await createdWith(fixture);

      expect(TestBed.inject(GameStateService).state()).toMatchObject({
        gameId: 'game-1',
        quizId: 'quiz-2',
        status: 'PENDING',
        participants: [{ order: 1, name: 'Léa', cumulative_score: 0 }, { order: 2, name: 'Tom', cumulative_score: 0 }],
      });
    });

    it('goes to the lobby once the game is created', async () => {
      const fixture = render();

      await createdWith(fixture);

      expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
    });

    it('warns with an error toast "Une partie est déjà en cours" when the hub refuses with 409 ACTIVE_GAME_EXISTS', async () => {
      const fixture = render();

      await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');

      expect(toastsOf()).toEqual([{ message: 'Une partie est déjà en cours', type: 'error' }]);
    });

    describe('after a 409 ACTIVE_GAME_EXISTS, when the latest game is PENDING (US-ANG-006 CA-26, decision #182)', () => {
      const pendingGame = {
        id: 'game-9', quizId: 'quiz-1', status: 'PENDING' as const,
        participants: [{ order: 1, name: 'Zoé' }, { order: 2, name: 'Max' }],
      };
      const actionOf = () => TestBed.inject(ToastService).notifications()[0].action;

      it('offers the action "Reprendre la partie" on the same error toast', async () => {
        const fixture = render();
        getLatest.mockResolvedValue(pendingGame);

        await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');

        expect(toastsOf()).toEqual([{ message: 'Une partie est déjà en cours', type: 'error' }]);
        expect(actionOf()?.label).toBe('Reprendre la partie');
      });

      it('leaves the toast up until it is clicked or closed: no duration (decision #200)', async () => {
        const fixture = render();
        getLatest.mockResolvedValue(pendingGame);

        await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');

        expect(TestBed.inject(ToastService).notifications()[0].duration).toBeUndefined();
      });

      it('keeps the button disabled, and asks the hub for nothing more, until the toast is shown', async () => {
        const fixture = render();
        let answer: (game: Game) => void = () => {};
        getLatest.mockReturnValue(new Promise<Game>(resolve => { answer = resolve; }));

        await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');
        await clickCreate(fixture);

        expect(create).toHaveBeenCalledTimes(1);
        expect(createButton(fixture)?.disabled).toBe(true);
        expect(toastsOf()).toEqual([]);

        answer(pendingGame);
        await vi.waitFor(() => expect(toastsOf()).toHaveLength(1));
        await fixture.whenStable();

        expect(actionOf()?.label).toBe('Reprendre la partie');
        expect(createButton(fixture)?.disabled).toBe(false);
      });

      it('lands on the same lobby when the action is run twice, without reading the hub again', async () => {
        const fixture = render();
        await runTheAction(fixture);
        const once = TestBed.inject(GameStateService).state();

        actionOf()?.run();
        await fixture.whenStable();

        expect(TestBed.inject(GameStateService).state()).toEqual(once);
        expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
        expect(getLatest).toHaveBeenCalledTimes(1);
        expect(create).toHaveBeenCalledTimes(1);
      });

      const runTheAction = async (fixture: ComponentFixture<GameCreate>) => {
        getLatest.mockResolvedValue(pendingGame);
        await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');
        actionOf()?.run();
        await fixture.whenStable();
      };

      it('goes to the lobby when the action is run, and not before', async () => {
        const fixture = render();
        getLatest.mockResolvedValue(pendingGame);
        await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');
        expect(TestBed.inject(Router).url).toBe('/');

        actionOf()?.run();
        await fixture.whenStable();

        expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
      });

      it('overwrites nothing and goes nowhere when the action is run while a game is already piloted (decision #200)', async () => {
        const fixture = render();
        getLatest.mockResolvedValue(pendingGame);
        await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');
        const gameState = TestBed.inject(GameStateService);
        gameState.initFromGame(pendingGame);
        gameState.applyStart({ participants: [{ order: 1, buzzer_username: 'buzzer-01' }, { order: 2, buzzer_username: 'buzzer-02' }] });
        const piloted = gameState.state();

        actionOf()?.run();
        await fixture.whenStable();

        expect(piloted.status).toBe('OPEN');
        expect(gameState.state()).toEqual(piloted);
        expect(TestBed.inject(Router).url).toBe('/');
      });

      it('makes that game the game in progress, PENDING, its participants at 0 point, when the action is run', async () => {
        const fixture = render();

        await runTheAction(fixture);

        expect(TestBed.inject(GameStateService).state()).toMatchObject({
          gameId: 'game-9',
          quizId: 'quiz-1',
          status: 'PENDING',
          participants: [{ order: 1, name: 'Zoé', cumulative_score: 0 }, { order: 2, name: 'Max', cumulative_score: 0 }],
        });
      });
    });

    describe('after a 409 ACTIVE_GAME_EXISTS, when the latest game cannot be offered', () => {
      const noticeOf = () => {
        const [notice] = TestBed.inject(ToastService).notifications();
        return { message: notice.message, type: notice.type, duration: notice.duration, action: notice.action };
      };

      it('keeps the plain error toast, with its 4 s duration, when the read fails', async () => {
        const fixture = render();
        getLatest.mockRejectedValue(new Error('hub unreachable'));

        await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');

        expect(noticeOf()).toEqual({ message: 'Une partie est déjà en cours', type: 'error', duration: 4000, action: undefined });
      });

      it.each<[string, Game | null]>([
        ['no game at all', null],
        ...(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED', 'COMPLETED', 'IN_ERROR'] as const)
          .map((status): [string, Game] => [`a ${status} game`, { id: 'game-9', quizId: 'quiz-1', status, participants: [] }]),
      ])('keeps the plain error toast, with its 4 s duration, when the latest game is %s', async (_label, latest) => {
        const fixture = render();
        getLatest.mockResolvedValue(latest);

        await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');

        expect(noticeOf()).toEqual({ message: 'Une partie est déjà en cours', type: 'error', duration: 4000, action: undefined });
      });
    });

    it('warns with an error toast "Le quiz sélectionné n\'existe plus" when the hub refuses with 404 QUIZ_NOT_FOUND', async () => {
      const fixture = render();

      await refusedWith(fixture, 404, 'QUIZ_NOT_FOUND');

      expect(toastsOf()).toEqual([{ message: 'Le quiz sélectionné n\'existe plus', type: 'error' }]);
    });

    it('asks the hub for the quizzes again after a 404 QUIZ_NOT_FOUND, and offers the new list', async () => {
      const fixture = render();
      list.mockReturnValue(of([{ id: 'quiz-1', name: 'Géographie' }]));

      await refusedWith(fixture, 404, 'QUIZ_NOT_FOUND');

      expect(list).toHaveBeenCalledTimes(2);
      expect(optionsOf(fixture).map(option => option.textContent?.trim()))
        .toEqual(['— Sélectionner un quiz —', 'Géographie']);
    });

    it('shows the load error and keeps the previous list when the reload after a 404 QUIZ_NOT_FOUND fails (CA-31)', async () => {
      const fixture = render();
      list.mockReturnValue(throwError(() => new Error('hub unreachable')));

      await refusedWith(fixture, 404, 'QUIZ_NOT_FOUND');

      expect(textOf(fixture, 'quizzes-error')).toBe('Impossible de charger les quiz. Rechargez la page pour réessayer.');
      expect(optionsOf(fixture).map(option => option.textContent?.trim()))
        .toEqual(['— Sélectionner un quiz —', 'Géographie', 'Cinéma']);
    });

    it('clears the load error when a later reload succeeds (CA-31)', async () => {
      const fixture = render();
      list.mockReturnValue(throwError(() => new Error('hub unreachable')));
      await refusedWith(fixture, 404, 'QUIZ_NOT_FOUND');
      expect(element(fixture).querySelector('[data-testid="quizzes-error"]')).not.toBeNull();
      list.mockReturnValue(of([{ id: 'quiz-1', name: 'Géographie' }]));
      await chooseQuiz(fixture, 'quiz-2');

      await clickCreate(fixture);

      expect(element(fixture).querySelector('[data-testid="quizzes-error"]')).toBeNull();
      expect(optionsOf(fixture).map(option => option.textContent?.trim()))
        .toEqual(['— Sélectionner un quiz —', 'Géographie']);
    });

    it('forgets the quiz that no longer exists: the placeholder is back and nothing can be created until another is chosen', async () => {
      const fixture = render();
      list.mockReturnValue(of([{ id: 'quiz-1', name: 'Géographie' }]));

      await refusedWith(fixture, 404, 'QUIZ_NOT_FOUND');

      const select = element(fixture).querySelector<HTMLSelectElement>('[data-testid="quiz-select"]');
      expect(select?.selectedIndex).toBe(0);
      expect(createButton(fixture)?.disabled).toBe(true);
    });

    it.each<[string, number, string]>([
      ['409 ACTIVE_GAME_EXISTS', 409, 'ACTIVE_GAME_EXISTS'],
      ['404 QUIZ_NOT_FOUND', 404, 'QUIZ_NOT_FOUND'],
    ])('goes nowhere and leaves the game state alone on a %s', async (_label, status, code) => {
      const fixture = render();

      await refusedWith(fixture, status, code);

      expect(TestBed.inject(Router).url).toBe('/');
      expect(TestBed.inject(GameStateService).state()).toMatchObject({ gameId: null, status: null, participants: [] });
    });

    it('does not reload the quizzes on a 409 ACTIVE_GAME_EXISTS: the quiz is still there', async () => {
      const fixture = render();

      await refusedWith(fixture, 409, 'ACTIVE_GAME_EXISTS');

      expect(list).toHaveBeenCalledTimes(1);
    });

    it.each<[string, number, string]>([
      ['a 500', 500, 'INTERNAL_SERVER_ERROR'],
      ['a lost connection', 0, 'UNKNOWN'],
      ['a 400 VALIDATION_ERROR, which this screen cannot cause (decision #151)', 400, 'VALIDATION_ERROR'],
      ['a 422, which a creation never gets (decision #151)', 422, 'INVALID_TRANSITION'],
      ['a 404 other than QUIZ_NOT_FOUND', 404, 'NOT_FOUND'],
      ['a 409 other than ACTIVE_GAME_EXISTS', 409, 'CONFLICT_ERROR'],
    ])('warns with a generic error toast on %s, and goes nowhere', async (_label, status, code) => {
      const fixture = render();

      await refusedWith(fixture, status, code);

      expect(toastsOf()).toEqual([{ message: 'La partie n\'a pas pu être créée', type: 'error' }]);
      expect(TestBed.inject(Router).url).toBe('/');
      expect(TestBed.inject(GameStateService).state().gameId).toBeNull();
      expect(list).toHaveBeenCalledTimes(1);
    });

    it('asks the hub only once when the button is clicked again before the hub has answered', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillForm(fixture, 'quiz-2', ['Léa']);

      await clickCreate(fixture);
      await clickCreate(fixture);

      expect(create).toHaveBeenCalledTimes(1);
      expect(createButton(fixture)?.disabled).toBe(true);
    });

    it('asks the hub only once when two clicks reach the handler before the page renders again', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillForm(fixture, 'quiz-2', ['Léa']);
      const page = fixture.componentInstance as unknown as { onCreateClick(): Promise<void> };

      void page.onCreateClick();
      void page.onCreateClick();

      expect(create).toHaveBeenCalledTimes(1);
    });

    it('asks nothing of the hub when the handler is reached while the form is invalid', async () => {
      const fixture = render();
      await fixture.whenStable();
      const page = fixture.componentInstance as unknown as { onCreateClick(): Promise<void> };

      await page.onCreateClick();

      expect(create).not.toHaveBeenCalled();
      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
    });

    it('enables the button again after a refusal, so that the master can try again', async () => {
      const fixture = render();

      await refusedWith(fixture, 500, 'INTERNAL_SERVER_ERROR');

      expect(createButton(fixture)?.disabled).toBe(false);
    });

    it('sends the names without the spaces around them (decision #150)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillForm(fixture, 'quiz-1', ['  Léa ', '\tTom']);

      await clickCreate(fixture);

      expect(create).toHaveBeenCalledWith('quiz-1', ['Léa', 'Tom']);
    });
  });

  describe('linking each participant to its error (US-ANG-006 CA-29)', () => {
    const inputs = (fixture: ComponentFixture<GameCreate>) =>
      Array.from(element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="participant-input"]'));
    const errors = (fixture: ComponentFixture<GameCreate>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="participant-error"]'));
    const typeIn = async (fixture: ComponentFixture<GameCreate>, index: number, text: string) => {
      const input = inputs(fixture)[index];
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const describedBy = (fixture: ComponentFixture<GameCreate>) => inputs(fixture).map(input => input.getAttribute('aria-describedby'));
    const add = async (fixture: ComponentFixture<GameCreate>) => {
      (element(fixture).querySelector('[data-testid="add-participant"]') as HTMLButtonElement).click();
      await fixture.whenStable();
    };

    it('points each participant in error at its own message, with distinct ids', async () => {
      const fixture = render();
      await add(fixture);
      await typeIn(fixture, 0, 'Léa');
      await typeIn(fixture, 1, 'Zoé');
      await typeIn(fixture, 0, '');
      await typeIn(fixture, 1, 'a'.repeat(51));

      const [first, second] = describedBy(fixture);
      const [firstError, secondError] = errors(fixture);
      expect(errors(fixture)).toHaveLength(2);
      expect(element(fixture).querySelector(`[id="${first}"]`)).toBe(firstError);
      expect(element(fixture).querySelector(`[id="${second}"]`)).toBe(secondError);
      expect(first).not.toBe(second);
    });

    it('links only the participant whose message is shown, and drops the link once the name is fixed', async () => {
      const fixture = render();
      await add(fixture);
      await typeIn(fixture, 0, 'Léa');
      await typeIn(fixture, 1, 'léA');
      expect(describedBy(fixture).map(id => id !== null)).toEqual([false, true]);

      await typeIn(fixture, 1, 'Zoé');

      expect(describedBy(fixture)).toEqual([null, null]);
    });

    it('carries no aria-describedby on a participant nobody has typed in', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(describedBy(fixture)).toEqual([null]);
    });
  });
});
