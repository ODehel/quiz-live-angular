import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { defer, Observable, of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { ToastService } from '../../core/toast/toast.service';
import { LoadError } from '../../shared/ui/load-error/load-error';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { ThemeList as ThemeListData, ThemeService } from '../../core/themes/theme.service';
import { Question, QuestionList as QuestionListData, QuestionService } from '../../core/questions/question.service';
import { QuestionList } from './question-list';
import { QuestionAdvancedFilters } from './question-advanced-filters';

describe('QuestionList', () => {
  const themes: ThemeListData = {
    themes: [
      { id: 'theme-1', name: 'Géographie', createdAt: '2026-10-14T12:00:00.000Z', lastUpdatedAt: null },
      { id: 'theme-2', name: 'Musique', createdAt: '2026-10-15T12:00:00.000Z', lastUpdatedAt: null },
    ],
    total: 2,
  };

  const mcq: Question = {
    id: 'question-1', themeId: 'theme-1', title: 'Quelle est la capitale de l\'Australie ?', type: 'MCQ',
    level: 3, timeLimit: 30, points: 200, imagePath: '/uploads/questions/question-1-image.jpg', audioPath: null,
  };
  const speed: Question = {
    id: 'question-2', themeId: 'theme-2', title: 'Reconnaissez ce morceau de musique classique', type: 'SPEED',
    level: 4, timeLimit: 15, points: 300, imagePath: null, audioPath: '/uploads/questions/question-2-audio.mp3',
  };
  const plain: Question = {
    id: 'question-3', themeId: 'theme-1', title: 'Quelle mer borde la Croatie ?', type: 'MCQ',
    level: 1, timeLimit: 25, points: 100, imagePath: null, audioPath: null,
  };
  const both: Question = { ...speed, id: 'question-4', imagePath: '/uploads/questions/question-4-image.jpg' };

  const questionsOf = (
    questions: Question[],
    total = questions.length,
    { page = 1, totalPages = 1 } = {},
  ): QuestionListData => ({ questions, page, total, totalPages });

  let list: ReturnType<typeof vi.fn>;
  let listThemes: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.fn>;
  let deleteQuestion: ReturnType<typeof vi.fn>;
  let ask: ReturnType<typeof vi.fn<ConfirmationService['ask']>>;

  const render = (
    questions: Observable<QuestionListData> | ((page: number) => Observable<QuestionListData>),
    themeList: Observable<ThemeListData> = of(themes),
  ) => {
    list = vi.fn(typeof questions === 'function' ? questions : () => questions);
    listThemes = vi.fn(() => themeList);
    navigate = vi.fn(() => Promise.resolve(true));
    deleteQuestion = vi.fn();
    ask = vi.fn<ConfirmationService['ask']>(() => new Promise<boolean>(() => undefined));
    TestBed.configureTestingModule({
      providers: [
        { provide: QuestionService, useValue: { list, delete: deleteQuestion } },
        { provide: ConfirmationService, useValue: { ask } },
        { provide: ThemeService, useValue: { list: listThemes } },
        { provide: Router, useValue: { navigate } },
      ],
    });
    stubIconIn(QuestionList);
    stubIconIn(QuestionAdvancedFilters);
    stubIconIn(LoadError);
    return TestBed.createComponent(QuestionList);
  };

  const element = (fixture: ComponentFixture<QuestionList>) => fixture.nativeElement as HTMLElement;
  const cards = (fixture: ComponentFixture<QuestionList>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="question-card"]'));
  const textIn = (card: Element, testId: string) =>
    card.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();
  const iconsIn = (fixture: ComponentFixture<QuestionList>, card: Element, testId: string) =>
    fixture.debugElement
      .queryAll(By.css(`[data-testid="${testId}"] app-icon`))
      .filter(icon => card.contains(icon.nativeElement))
      .map(icon => icon.componentInstance.name());

  it('is titled "Questions"', async () => {
    const fixture = render(of(questionsOf([mcq])));

    await fixture.whenStable();

    expect(element(fixture).querySelector('[data-testid="questions-title"]')?.textContent?.trim()).toBe('Questions');
  });

  describe('edit pencil (CA-10)', () => {
    const pencils = (fixture: ComponentFixture<QuestionList>) =>
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="question-edit"]'));

    it('is on every card, as a button named "Modifier la question", with a pencil icon', async () => {
      const fixture = render(of(questionsOf([mcq, speed])));

      await fixture.whenStable();

      expect(pencils(fixture).length).toBe(2);
      expect(pencils(fixture).map(button => button.getAttribute('aria-label'))).toEqual(['Modifier la question', 'Modifier la question']);
      expect(pencils(fixture)[0].querySelector('app-icon')?.getAttribute('name')).toBe('pencil');
    });

    it('opens the edit page of its own question, whichever card it is on', async () => {
      const fixture = render(of(questionsOf([mcq, speed])));
      await fixture.whenStable();

      pencils(fixture)[1].click();

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/questions', 'question-2']);
    });
  });

  describe('delete trash (CA-11)', () => {
    const trashes = (fixture: ComponentFixture<QuestionList>) =>
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="question-delete"]'));

    it('is on every card, as a button named "Supprimer la question", with a trash icon', async () => {
      const fixture = render(of(questionsOf([mcq, speed])));

      await fixture.whenStable();

      expect(trashes(fixture).length).toBe(2);
      expect(trashes(fixture).map(button => button.getAttribute('aria-label'))).toEqual(['Supprimer la question', 'Supprimer la question']);
      expect(trashes(fixture)[0].querySelector('app-icon')?.getAttribute('name')).toBe('trash-2');
    });

    describe('a click on it', () => {
      const clickTrash = async (fixture: ComponentFixture<QuestionList>, index = 0) => {
        trashes(fixture)[index].click();
        await fixture.whenStable();
      };

      it('asks for a destructive confirmation that names the question, before any request (CA-11)', async () => {
        const fixture = render(of(questionsOf([mcq, speed])));
        await fixture.whenStable();

        await clickTrash(fixture, 1);

        expect(ask).toHaveBeenCalledExactlyOnceWith({
          title: 'Supprimer la question ?',
          message: 'La question « Reconnaissez ce morceau de musique classique » sera supprimée.',
          confirmLabel: 'Supprimer',
          cancelLabel: 'Annuler',
          variant: 'destructive',
        });
        expect(deleteQuestion).not.toHaveBeenCalled();
      });

      it('deletes the question of the clicked card once the confirmation is accepted (CA-12)', async () => {
        const fixture = render(of(questionsOf([mcq, speed])));
        ask.mockResolvedValue(true);
        deleteQuestion.mockResolvedValue(undefined);
        await fixture.whenStable();

        await clickTrash(fixture, 1);

        expect(deleteQuestion).toHaveBeenCalledExactlyOnceWith('question-2');
      });

      const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration }));

      it.each([
        { cause: 'the question is gone (404)', failure: () => Promise.reject(new HttpErrorResponse({ status: 404, error: { status: 404, error: 'QUESTION_NOT_FOUND', message: 'x' } })) },
        { cause: 'the hub fails (500)', failure: () => Promise.reject(new HttpErrorResponse({ status: 500 })) },
        { cause: 'another conflict (409)', failure: () => Promise.reject(new HttpErrorResponse({ status: 409, error: { status: 409, error: 'OTHER', message: 'x' } })) },
        { cause: 'the network is down', failure: () => Promise.reject(new Error('offline')) },
      ])('warns with "La question n\'a pas pu être supprimée" and reloads nothing when $cause (CA-12)', async ({ failure }) => {
        const fixture = render(of(questionsOf([mcq])));
        ask.mockResolvedValue(true);
        deleteQuestion.mockImplementation(failure);
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(toasts()).toEqual([{ message: 'La question n\'a pas pu être supprimée', type: 'error', duration: 4000 }]);
        expect(list).toHaveBeenCalledTimes(1);
        expect(cards(fixture)).toHaveLength(1);
      });

      it.each([
        { code: 'QUESTION_IN_QUIZ', message: 'Cette question appartient à un ou plusieurs quiz' },
        { code: 'QUESTION_IN_GAME', message: 'Cette question a été jouée dans une partie' },
      ])('explains the $code refusal in an error toast of 4 seconds, and reloads nothing (CA-12)', async ({ code, message }) => {
        const fixture = render(of(questionsOf([mcq])));
        ask.mockResolvedValue(true);
        deleteQuestion.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { status: 409, error: code, message: 'x' } }));
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(toasts()).toEqual([{ message, type: 'error', duration: 4000 }]);
        expect(list).toHaveBeenCalledTimes(1);
        expect(cards(fixture)).toHaveLength(1);
      });

      describe('once the hub has deleted the question', () => {
        // Un hub doublé : `delete` retire la question, `list` rend les restantes, vingt par page.
        const renderWithHub = (initial: Question[]) => {
          let remaining = initial;
          const fixture = render((page: number) => of(questionsOf(
            remaining.slice((page - 1) * 20, page * 20), remaining.length, { page, totalPages: Math.ceil(remaining.length / 20) },
          )));
          deleteQuestion.mockImplementation(async (id: string) => { remaining = remaining.filter(candidate => candidate.id !== id); });
          ask.mockResolvedValue(true);
          return fixture;
        };

        it('reloads the page that is shown, not the first one, and drops the card (CA-12)', async () => {
          const many = Array.from({ length: 25 }, (_, index) => ({ ...plain, id: `question-${index}`, title: `Question ${index} ?` }));
          const fixture = renderWithHub(many);
          await fixture.whenStable();
          element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
          await fixture.whenStable();

          await clickTrash(fixture);

          expect(list).toHaveBeenLastCalledWith(2, {});
          expect(list).toHaveBeenCalledTimes(3);
          expect(cards(fixture)).toHaveLength(4);
          expect(toasts()).toEqual([]);
        });

        it('falls back on the last page that exists when the deleted question was alone on the last one (CA-9)', async () => {
          const many = Array.from({ length: 21 }, (_, index) => ({ ...plain, id: `question-${index}`, title: `Question ${index} ?` }));
          const fixture = renderWithHub(many);
          await fixture.whenStable();
          element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
          await fixture.whenStable();

          await clickTrash(fixture);

          expect(cards(fixture)).toHaveLength(20);
          expect(element(fixture).querySelector('[data-testid="question-total"]')?.textContent?.trim()).toBe('20 au total');
        });

        it('falls back on the last page that exists, which is not the first one, when the last page empties (CA-9)', async () => {
          const many = Array.from({ length: 41 }, (_, index) => ({ ...plain, id: `question-${index}`, title: `Question ${index} ?` }));
          const fixture = renderWithHub(many);
          await fixture.whenStable();
          for (let step = 0; step < 2; step++) {
            element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
            await fixture.whenStable();
          }

          await clickTrash(fixture);

          expect(list).toHaveBeenLastCalledWith(2, {});
          expect(cards(fixture)).toHaveLength(20);
          expect(element(fixture).querySelector('[data-testid="question-total"]')?.textContent?.trim()).toBe('40 au total');
        });

        it('does not load page 0 when the deletion empties the whole list (CA-9)', async () => {
          const fixture = renderWithHub([plain]);
          await fixture.whenStable();

          await clickTrash(fixture);

          expect(list).not.toHaveBeenCalledWith(0, {});
          expect(list).toHaveBeenCalledTimes(2);
          expect(cards(fixture)).toHaveLength(0);
        });
      });

      it('does nothing when the deletion is cancelled: no request, no reload, no toast (CA-11)', async () => {
        const fixture = render(of(questionsOf([mcq])));
        ask.mockResolvedValue(false);
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(deleteQuestion).not.toHaveBeenCalled();
        expect(list).toHaveBeenCalledTimes(1);
        expect(TestBed.inject(ToastService).notifications()).toEqual([]);
      });
    });
  });

  describe('new question button (CA-13)', () => {
    const button = (fixture: ComponentFixture<QuestionList>) =>
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="new-question-button"]');

    it('is there from the start, before the hub has answered, and reads "Nouvelle question"', async () => {
      const fixture = render(new Subject<QuestionListData>(), new Subject<ThemeListData>());

      await fixture.whenStable();

      expect(button(fixture)?.textContent?.trim()).toBe('Nouvelle question');
    });

    it('opens the creation form when clicked', async () => {
      const fixture = render(of(questionsOf([mcq])));
      await fixture.whenStable();

      button(fixture)?.click();

      expect(navigate).toHaveBeenCalledWith(['/content/questions/new']);
    });
  });

  describe('loading', () => {
    it('asks the hub for the questions and the themes at once, without waiting for one to ask the other', async () => {
      const questions = new Subject<QuestionListData>();
      const themeList = new Subject<ThemeListData>();

      const fixture = render(questions, themeList);
      await fixture.whenStable();

      expect(questions.observed).toBe(true);
      expect(themeList.observed).toBe(true);
    });

    it('shows nothing until both the questions and the themes have arrived', async () => {
      const questions = new Subject<QuestionListData>();
      const themeList = new Subject<ThemeListData>();
      const fixture = render(questions, themeList);
      await fixture.whenStable();

      questions.next(questionsOf([mcq], 147));
      questions.complete();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(cards(fixture)).toHaveLength(0);
      expect(element(fixture).querySelector('[data-testid="question-total"]')).toBeNull();
    });

    it('shows the questions as soon as both have arrived', async () => {
      const questions = new Subject<QuestionListData>();
      const themeList = new Subject<ThemeListData>();
      const fixture = render(questions, themeList);
      await fixture.whenStable();

      questions.next(questionsOf([mcq], 147));
      questions.complete();
      themeList.next(themes);
      themeList.complete();
      await fixture.whenStable();

      expect(cards(fixture)).toHaveLength(1);
    });

    it('shows no total before the hub has answered', async () => {
      const fixture = render(new Subject<QuestionListData>(), new Subject<ThemeListData>());

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="question-total"]')).toBeNull();
    });
  });

  describe('when the list cannot be loaded', () => {
    const down = () => throwError(() => new Error('hub unreachable'));
    const errorOf = (fixture: ComponentFixture<QuestionList>) =>
      element(fixture).querySelector('[data-testid="questions-error"]');
    const total = (fixture: ComponentFixture<QuestionList>) =>
      element(fixture).querySelector('[data-testid="question-total"]');
    const control = (fixture: ComponentFixture<QuestionList>, testId: string) =>
      element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    const twoPages = (page: number) => of(page === 1
      ? questionsOf([mcq], 22, { page: 1, totalPages: 2 })
      : questionsOf([speed], 22, { page: 2, totalPages: 2 }));

    it.each([
      ['the questions', () => render(down())],
      ['the themes', () => render(of(questionsOf([mcq])), down())],
      ['both', () => render(down(), down())],
    ])('replaces the whole page with an alert when %s cannot be loaded', async (_case, build) => {
      const fixture = build();

      await fixture.whenStable();

      expect(errorOf(fixture)?.querySelector('[role="alert"]')?.textContent?.trim()).toBe('Impossible de charger les questions.');
      expect(cards(fixture)).toHaveLength(0);
      // Jamais « 0 au total » sur un échec : la liste est inconnue, pas vide.
      expect(total(fixture)).toBeNull();
      expect(element(fixture).querySelector('app-paginator')).toBeNull();
    });

    it('keeps the title and the "Nouvelle question" button', async () => {
      const fixture = render(down());

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="questions-title"]')?.textContent?.trim()).toBe('Questions');
      expect(Array.from(element(fixture).querySelectorAll('.page-header button')).map(button => button.textContent?.trim()))
        .toEqual(['Nouvelle question']);
    });

    it('asks again with the same filters on "Réessayer", says it is trying, then shows the list (CA-44)', async () => {
      const secondAnswer = new Subject<QuestionListData>();
      let hubDown = false;
      const fixture = render(() => (hubDown ? down() : list.mock.calls.length === 1 ? of(questionsOf([mcq])) : secondAnswer));
      await fixture.whenStable();
      hubDown = true;
      control(fixture, 'filter-type-SPEED')?.click();
      await fixture.whenStable();
      expect(control(fixture, 'load-retry')?.textContent?.trim()).toBe('Réessayer');
      hubDown = false;

      control(fixture, 'load-retry')?.click();
      await fixture.whenStable();

      expect(list).toHaveBeenCalledTimes(3);
      expect(list).toHaveBeenLastCalledWith(1, { type: 'SPEED' });
      expect(control(fixture, 'load-retry')?.textContent?.trim()).toBe('Nouvel essai…');

      secondAnswer.next(questionsOf([speed]));
      secondAnswer.complete();
      await fixture.whenStable();

      expect(errorOf(fixture)).toBeNull();
      expect(cards(fixture).map(card => textIn(card, 'question-title'))).toEqual([speed.title]);
    });

    it('reads the themes again on "Réessayer" when they are what failed', async () => {
      let themesDown = true;
      const fixture = render(of(questionsOf([mcq])), defer(() => (themesDown ? down() : of(themes))));
      await fixture.whenStable();
      themesDown = false;

      control(fixture, 'load-retry')?.click();
      await fixture.whenStable();

      expect(cards(fixture).map(card => textIn(card, 'question-theme'))).toEqual(['Géographie']);
    });

    it('shows no message when everything loads, nor while the hub has not answered', async () => {
      const loaded = render(of(questionsOf([mcq])));
      await loaded.whenStable();
      TestBed.resetTestingModule();
      const waiting = render(new Subject<QuestionListData>());
      await waiting.whenStable();

      expect(errorOf(loaded)).toBeNull();
      expect(errorOf(waiting)).toBeNull();
    });

    describe('on a page change', () => {
      const failOnSecondPage = (page: number) => (page === 1 ? twoPages(1) : down());

      it('replaces the list of the page left with the message, without the stale cards nor total', async () => {
        const fixture = render(failOnSecondPage);
        await fixture.whenStable();

        control(fixture, 'paginator-next')?.click();
        await fixture.whenStable();

        expect(errorOf(fixture)).not.toBeNull();
        expect(cards(fixture)).toHaveLength(0);
        expect(total(fixture)).toBeNull();
      });

      it('still loads the page asked for next, and the message goes away', async () => {
        let secondPageFails = true;
        const fixture = render(page => (page === 2 && secondPageFails ? down() : twoPages(page)));
        await fixture.whenStable();
        control(fixture, 'paginator-next')?.click();
        await fixture.whenStable();
        secondPageFails = false;

        control(fixture, 'paginator-next')?.click();
        await fixture.whenStable();

        expect(list).toHaveBeenLastCalledWith(2, {});
        expect(errorOf(fixture)).toBeNull();
        expect(cards(fixture).map(card => textIn(card, 'question-title'))).toEqual([speed.title]);
        expect(total(fixture)?.textContent?.trim()).toBe('22 au total');
      });

      it('still loads the previous page when the next one failed', async () => {
        const threePages = (page: number) => (page === 3
          ? down()
          : of(questionsOf([page === 1 ? mcq : speed], 50, { page, totalPages: 3 })));
        const fixture = render(threePages);
        await fixture.whenStable();
        control(fixture, 'paginator-next')?.click();
        await fixture.whenStable();
        control(fixture, 'paginator-next')?.click();
        await fixture.whenStable();
        expect(errorOf(fixture)).not.toBeNull();

        control(fixture, 'paginator-previous')?.click();
        await fixture.whenStable();

        expect(list).toHaveBeenCalledTimes(4);
        expect(list).toHaveBeenLastCalledWith(1, {});
        expect(errorOf(fixture)).toBeNull();
        expect(cards(fixture).map(card => textIn(card, 'question-title'))).toEqual([mcq.title]);
      });
    });

    describe('when the reload after a deletion fails', () => {
      it('shows the message, then loads the next page asked for', async () => {
        let reloadFails = false;
        const fixture = render(page => (reloadFails ? down() : twoPages(page)));
        ask.mockResolvedValue(true);
        deleteQuestion.mockImplementation(async () => { reloadFails = true; });
        await fixture.whenStable();

        element(fixture).querySelector<HTMLButtonElement>('[data-testid="question-delete"]')?.click();
        await fixture.whenStable();
        expect(errorOf(fixture)).not.toBeNull();
        expect(cards(fixture)).toHaveLength(0);
        reloadFails = false;
        control(fixture, 'paginator-next')?.click();
        await fixture.whenStable();

        expect(errorOf(fixture)).toBeNull();
        expect(cards(fixture).map(card => textIn(card, 'question-title'))).toEqual([speed.title]);
      });
    });
  });

  describe('total', () => {
    it('shows the total counted by the hub, not the number of questions on the page', async () => {
      const fixture = render(of(questionsOf([mcq, speed], 147)));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="question-total"]')?.textContent?.trim()).toBe('147 au total');
      expect(cards(fixture)).toHaveLength(2);
    });

    it('shows "0 au total" and no card when the hub has no question', async () => {
      const fixture = render(of(questionsOf([])));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="question-total"]')?.textContent?.trim()).toBe('0 au total');
      expect(cards(fixture)).toHaveLength(0);
    });
  });

  describe('a question card', () => {
    it('shows one card per question, in the order of the hub', async () => {
      const fixture = render(of(questionsOf([mcq, speed, plain])));

      await fixture.whenStable();

      expect(cards(fixture).map(card => textIn(card, 'question-title'))).toEqual([mcq.title, speed.title, plain.title]);
    });

    it('shows the whole title, the card cuts it to two lines by its style', async () => {
      const longTitle = 'Combien de joueurs composent une équipe de rugby à XV sur le terrain lors d\'un match officiel ?';
      const fixture = render(of(questionsOf([{ ...mcq, title: longTitle }])));

      await fixture.whenStable();

      expect(textIn(cards(fixture)[0], 'question-title')).toBe(longTitle);
    });

    it('shows the name of the theme of the question', async () => {
      const fixture = render(of(questionsOf([mcq, speed])));

      await fixture.whenStable();

      expect(cards(fixture).map(card => textIn(card, 'question-theme'))).toEqual(['Géographie', 'Musique']);
    });

    it('shows no theme, and never the raw identifier, when the theme is not among those the hub listed', async () => {
      const fixture = render(of(questionsOf([{ ...mcq, themeId: 'theme-unknown' }])));

      await fixture.whenStable();

      expect(cards(fixture)[0].querySelector('[data-testid="question-theme"]')).toBeNull();
      expect(cards(fixture)[0].textContent).not.toContain('theme-unknown');
    });

    it('shows the MCQ or SPEED badge of the type, with its icon', async () => {
      const fixture = render(of(questionsOf([mcq, speed])));

      await fixture.whenStable();

      const [first, second] = cards(fixture);
      expect(textIn(first, 'question-type')).toBe('MCQ');
      expect(textIn(second, 'question-type')).toBe('SPEED');
      expect(iconsIn(fixture, first, 'question-type')).toEqual(['list']);
      expect(iconsIn(fixture, second, 'question-type')).toEqual(['zap']);
    });

    it.each([1, 2, 3, 4, 5])('shows five dots, filled up to the level, for a level of %i', async level => {
      const fixture = render(of(questionsOf([{ ...mcq, level }])));

      await fixture.whenStable();

      const dots = Array.from(cards(fixture)[0].querySelectorAll('[data-testid="level-dot"]'));
      expect(dots.map(dot => dot.classList.contains('filled'))).toEqual([1, 2, 3, 4, 5].map(rank => rank <= level));
      expect(textIn(cards(fixture)[0], 'question-level')).toBe(`Niveau ${level}`);
    });

    it('shows the duration in seconds', async () => {
      const fixture = render(of(questionsOf([mcq, speed])));

      await fixture.whenStable();

      expect(cards(fixture).map(card => textIn(card, 'question-duration'))).toEqual(['30s', '15s']);
    });

    it('shows the points with a plus sign', async () => {
      const fixture = render(of(questionsOf([mcq, speed])));

      await fixture.whenStable();

      expect(cards(fixture).map(card => textIn(card, 'question-points'))).toEqual(['+200', '+300']);
    });

    it('draws the clock next to the duration', async () => {
      const fixture = render(of(questionsOf([mcq])));

      await fixture.whenStable();

      expect(iconsIn(fixture, cards(fixture)[0], 'question-duration')).toEqual(['clock']);
    });
  });

  describe('paging', () => {
    const twoPages = (page: number) => of(page === 1
      ? questionsOf([mcq], 22, { page: 1, totalPages: 2 })
      : questionsOf([speed], 22, { page: 2, totalPages: 2 }));
    const part = (fixture: ComponentFixture<QuestionList>, testId: string) =>
      element(fixture).querySelector(`[data-testid="${testId}"]`) as HTMLElement;

    it('shows the paginator, on the page and the number of pages of the hub', async () => {
      const fixture = render(twoPages);

      await fixture.whenStable();

      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 2');
    });

    it.each([
      ['everything fits on one page', questionsOf([mcq], 1, { totalPages: 1 })],
      ['the hub has no question', questionsOf([], 0, { totalPages: 0 })],
    ])('leaves the paginator out when %s', async (_case, answer) => {
      const fixture = render(of(answer));

      await fixture.whenStable();

      expect(element(fixture).querySelector('app-paginator')).toBeNull();
    });

    it('asks the hub for the first page only, at first', async () => {
      const fixture = render(twoPages);

      await fixture.whenStable();

      expect(list).toHaveBeenCalledTimes(1);
      expect(list).toHaveBeenCalledWith(1, {});
    });

    it('loads and shows the next page on "Suivant"', async () => {
      const fixture = render(twoPages);
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(list).toHaveBeenLastCalledWith(2, {});
      expect(cards(fixture).map(card => textIn(card, 'question-title'))).toEqual([speed.title]);
      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 2 sur 2');
    });

    it('loads the previous page again on "Précédent"', async () => {
      const fixture = render(twoPages);
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      part(fixture, 'paginator-previous').click();
      await fixture.whenStable();

      expect(list).toHaveBeenLastCalledWith(1, {});
      expect(cards(fixture).map(card => textIn(card, 'question-title'))).toEqual([mcq.title]);
    });

    it('keeps the page in view while the next one is loading', async () => {
      const second = new Subject<QuestionListData>();
      const fixture = render(page => (page === 1 ? twoPages(1) : second));
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(cards(fixture).map(card => textIn(card, 'question-title'))).toEqual([mcq.title]);
      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 2');
    });

    it('drops a page that was asked for, then replaced by another one, when it answers late', async () => {
      const third = new Subject<QuestionListData>();
      const threePages = (page: number) => (page === 3
        ? third
        : of(questionsOf([page === 1 ? mcq : speed], 50, { page, totalPages: 3 })));
      const fixture = render(threePages);
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();
      expect(list).toHaveBeenLastCalledWith(3, {});

      part(fixture, 'paginator-previous').click();
      await fixture.whenStable();
      third.next(questionsOf([plain], 50, { page: 3, totalPages: 3 }));
      third.complete();
      await fixture.whenStable();

      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 3');
      expect(cards(fixture).map(card => textIn(card, 'question-title'))).toEqual([mcq.title]);
    });

    it('reads the themes once, not again at each page', async () => {
      let themeReads = 0;
      const fixture = render(twoPages, new Observable<ThemeListData>(subscriber => {
        themeReads += 1;
        subscriber.next(themes);
        subscriber.complete();
      }));
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(themeReads).toBe(1);
      expect(textIn(cards(fixture)[0], 'question-theme')).toBe('Musique');
    });
  });

  describe('media icons', () => {
    const mediaOf = (fixture: ComponentFixture<QuestionList>, card: Element) => ({
      image: iconsIn(fixture, card, 'question-image'),
      audio: iconsIn(fixture, card, 'question-audio'),
    });

    it('shows the image icon for a question with an image only', async () => {
      const fixture = render(of(questionsOf([mcq])));

      await fixture.whenStable();

      expect(mediaOf(fixture, cards(fixture)[0])).toEqual({ image: ['image'], audio: [] });
    });

    it('shows the audio icon for a question with an audio only', async () => {
      const fixture = render(of(questionsOf([speed])));

      await fixture.whenStable();

      expect(mediaOf(fixture, cards(fixture)[0])).toEqual({ image: [], audio: ['music'] });
    });

    it('shows both icons for a question with an image and an audio', async () => {
      const fixture = render(of(questionsOf([both])));

      await fixture.whenStable();

      expect(mediaOf(fixture, cards(fixture)[0])).toEqual({ image: ['image'], audio: ['music'] });
    });

    it('shows no media icon for a question without file', async () => {
      const fixture = render(of(questionsOf([plain])));

      await fixture.whenStable();

      expect(mediaOf(fixture, cards(fixture)[0])).toEqual({ image: [], audio: [] });
    });
  });

  describe('filters (CA-4 à CA-7)', () => {
    const control = <T extends HTMLElement>(fixture: ComponentFixture<QuestionList>, testId: string) =>
      element(fixture).querySelector<T>(`[data-testid="${testId}"]`)!;
    const choose = async (fixture: ComponentFixture<QuestionList>, testId: string, value: string) => {
      const select = control<HTMLSelectElement>(fixture, testId);
      select.value = value;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const textOf = (fixture: ComponentFixture<QuestionList>, testId: string) => control(fixture, testId)?.textContent?.trim();
    const click = async (fixture: ComponentFixture<QuestionList>, testId: string) => {
      control<HTMLButtonElement>(fixture, testId).click();
      await fixture.whenStable();
    };
    const openAdvanced = (fixture: ComponentFixture<QuestionList>) => click(fixture, 'filter-advanced');
    const twoPages = (page: number) =>
      of(page === 1 ? questionsOf([mcq], 2, { page: 1, totalPages: 2 }) : questionsOf([speed], 2, { page: 2, totalPages: 2 }));

    it('offers every theme and "Tous les thèmes", the latter chosen at first', async () => {
      const fixture = render(of(questionsOf([mcq])));

      await fixture.whenStable();

      const select = control<HTMLSelectElement>(fixture, 'filter-theme');
      expect(Array.from(select.options).map(option => option.textContent?.trim())).toEqual(['Tous les thèmes', 'Géographie', 'Musique']);
      expect(select.value).toBe('');
    });

    it('asks the hub for the questions of the chosen theme, from the first page', async () => {
      const fixture = render(of(questionsOf([mcq])));
      await fixture.whenStable();

      await choose(fixture, 'filter-theme', 'theme-2');

      expect(list).toHaveBeenLastCalledWith(1, { themeId: 'theme-2' });
    });

    it('asks the hub for the questions of the chosen type, and for all of them again on "Tous"', async () => {
      const fixture = render(of(questionsOf([mcq])));
      await fixture.whenStable();

      await click(fixture, 'filter-type-SPEED');
      expect(list).toHaveBeenLastCalledWith(1, { type: 'SPEED' });
      expect(control(fixture, 'filter-type-SPEED').getAttribute('aria-pressed')).toBe('true');
      expect(control(fixture, 'filter-type-ALL').getAttribute('aria-pressed')).toBe('false');

      await click(fixture, 'filter-type-ALL');
      expect(list).toHaveBeenLastCalledWith(1, {});
      expect(control(fixture, 'filter-type-ALL').getAttribute('aria-pressed')).toBe('true');
    });

    it('asks the hub for the questions between the chosen levels, bounds included', async () => {
      const fixture = render(of(questionsOf([mcq])));
      await fixture.whenStable();

      await openAdvanced(fixture);
      await choose(fixture, 'filter-level-min', '2');
      expect(list).toHaveBeenLastCalledWith(1, { levelMin: 2 });

      await choose(fixture, 'filter-level-max', '4');
      expect(list).toHaveBeenLastCalledWith(1, { levelMin: 2, levelMax: 4 });
    });

    it('combines the filters', async () => {
      const fixture = render(of(questionsOf([mcq])));
      await fixture.whenStable();

      await choose(fixture, 'filter-theme', 'theme-1');
      await click(fixture, 'filter-type-MCQ');
      await openAdvanced(fixture);
      await choose(fixture, 'filter-level-max', '3');

      expect(list).toHaveBeenLastCalledWith(1, { themeId: 'theme-1', type: 'MCQ', levelMax: 3 });
    });

    it('marks both level bounds in red and sends nothing while the minimum is above the maximum (CA-5)', async () => {
      const fixture = render(of(questionsOf([mcq])));
      await fixture.whenStable();
      await openAdvanced(fixture);
      await choose(fixture, 'filter-level-max', '2');
      const calls = list.mock.calls.length;

      await choose(fixture, 'filter-level-min', '4');

      expect(list).toHaveBeenCalledTimes(calls);
      expect(control(fixture, 'filter-level-min').getAttribute('aria-invalid')).toBe('true');
      expect(control(fixture, 'filter-level-max').getAttribute('aria-invalid')).toBe('true');
    });

    it('asks the hub again as soon as the range is valid', async () => {
      const fixture = render(of(questionsOf([mcq])));
      await fixture.whenStable();
      await openAdvanced(fixture);
      await choose(fixture, 'filter-level-max', '2');
      await choose(fixture, 'filter-level-min', '4');

      await choose(fixture, 'filter-level-max', '5');

      expect(list).toHaveBeenLastCalledWith(1, { levelMin: 4, levelMax: 5 });
      expect(control(fixture, 'filter-level-min').getAttribute('aria-invalid')).not.toBe('true');
    });

    it('keeps the last valid filters for the pages while the range is invalid', async () => {
      const fixture = render(twoPages);
      await fixture.whenStable();
      await openAdvanced(fixture);
      await choose(fixture, 'filter-level-max', '2');
      await choose(fixture, 'filter-level-min', '4');

      await click(fixture, 'paginator-next');

      expect(list).toHaveBeenLastCalledWith(2, { levelMax: 2 });
    });

    it('keeps the filters when paging', async () => {
      const fixture = render(twoPages);
      await fixture.whenStable();
      await click(fixture, 'filter-type-MCQ');

      await click(fixture, 'paginator-next');

      expect(list).toHaveBeenLastCalledWith(2, { type: 'MCQ' });
    });

    it('goes back to the first page when a filter changes', async () => {
      const fixture = render(twoPages);
      await fixture.whenStable();
      await click(fixture, 'paginator-next');

      await choose(fixture, 'filter-theme', 'theme-1');

      expect(list).toHaveBeenLastCalledWith(1, { themeId: 'theme-1' });
    });

    it('resets every filter on "Réinitialiser" and asks the hub without any filter (CA-7)', async () => {
      const fixture = render(of(questionsOf([mcq])));
      await fixture.whenStable();
      await choose(fixture, 'filter-theme', 'theme-2');
      await click(fixture, 'filter-type-SPEED');
      await openAdvanced(fixture);
      await choose(fixture, 'filter-level-min', '2');
      await choose(fixture, 'filter-level-max', '4');

      await click(fixture, 'filter-reset');

      expect(list).toHaveBeenLastCalledWith(1, {});
      expect(control<HTMLSelectElement>(fixture, 'filter-theme').value).toBe('');
      await openAdvanced(fixture);
      expect(control<HTMLSelectElement>(fixture, 'filter-level-min').value).toBe('');
      expect(control<HTMLSelectElement>(fixture, 'filter-level-max').value).toBe('');
      expect(control(fixture, 'filter-type-ALL').getAttribute('aria-pressed')).toBe('true');
    });

    it('shows the total of the filtered list', async () => {
      const fixture = render(of(questionsOf([mcq], 7)));
      await fixture.whenStable();

      expect(textOf(fixture, 'question-total')).toBe('7 au total');
    });

    it('says no question matches when the filters leave none', async () => {
      const fixture = render(of(questionsOf([], 0, { page: 1, totalPages: 0 })));
      await fixture.whenStable();
      await click(fixture, 'filter-type-SPEED');

      expect(textOf(fixture, 'questions-empty')).toBe('Aucune question ne correspond à ces filtres.');
    });

    it('does not say so when no filter is set, the bank is just empty', async () => {
      const fixture = render(of(questionsOf([], 0, { page: 1, totalPages: 0 })));

      await fixture.whenStable();

      expect(control(fixture, 'questions-empty')).toBeNull();
    });

    it('keeps the filters on screen when the list cannot be loaded', async () => {
      const fixture = render(throwError(() => new HttpErrorResponse({ status: 500 })));

      await fixture.whenStable();

      expect(control(fixture, 'questions-error')).not.toBeNull();
      expect(control(fixture, 'filter-theme')).not.toBeNull();
    });

    describe('popover « Filtres avancés »', () => {
      const popover = (fixture: ComponentFixture<QuestionList>) => control(fixture, 'filter-popover');

      it('is closed at first, and its button says so', async () => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();

        expect(popover(fixture)).toBeNull();
        expect(control(fixture, 'filter-advanced').getAttribute('aria-expanded')).toBe('false');
        expect(control(fixture, 'filter-advanced-count')).toBeNull();
      });

      it('opens and closes on its button', async () => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();

        await openAdvanced(fixture);
        expect(popover(fixture)).not.toBeNull();
        expect(control(fixture, 'filter-advanced').getAttribute('aria-expanded')).toBe('true');

        await openAdvanced(fixture);
        expect(popover(fixture)).toBeNull();
      });

      it.each([
        ['its cross', (fixture: ComponentFixture<QuestionList>) => control(fixture, 'filter-popover-close').click()],
        ['Escape', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
        ['a click outside', () => document.body.click()],
      ])('closes on %s', async (_, leave) => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);

        leave(fixture);
        await fixture.whenStable();

        expect(popover(fixture)).toBeNull();
      });

      it('stays open on a click inside', async () => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);

        popover(fixture).click();
        await fixture.whenStable();

        expect(popover(fixture)).not.toBeNull();
      });

      it.each([
        ['filter-duration', 'timeLimitMin', 'timeLimitMax', 10, 45],
        ['filter-points', 'pointsMin', 'pointsMax', 5, 20],
      ])('asks the hub for the questions within %s, bounds included (CA-4)', async (id, minKey, maxKey, min, max) => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);

        await choose(fixture, `${id}-min`, String(min));
        expect(list).toHaveBeenLastCalledWith(1, { [minKey]: min });

        await choose(fixture, `${id}-max`, String(max));
        expect(list).toHaveBeenLastCalledWith(1, { [minKey]: min, [maxKey]: max });

        await choose(fixture, `${id}-min`, '');
        expect(list).toHaveBeenLastCalledWith(1, { [maxKey]: max });
      });

      it.each([
        ['filter-duration', 30, 10],
        ['filter-points', 30, 10],
      ])('marks %s in red and sends nothing while the minimum is above the maximum (CA-5)', async (id, min, max) => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);
        await choose(fixture, `${id}-max`, String(max));
        const calls = list.mock.calls.length;

        await choose(fixture, `${id}-min`, String(min));

        expect(list).toHaveBeenCalledTimes(calls);
        expect(control(fixture, `${id}-min`).getAttribute('aria-invalid')).toBe('true');
        expect(control(fixture, `${id}-max`).getAttribute('aria-invalid')).toBe('true');
        expect(control(fixture, 'filter-level-min').getAttribute('aria-invalid')).toBeNull();
      });

      it.each([
        ['filter-duration-min', '4'],
        ['filter-duration-max', '61'],
        ['filter-points-min', '0'],
        ['filter-points-max', '51'],
        ['filter-points-min', '1.5'],
      ])('marks %s in red and sends nothing on %s, outside what the hub holds', async (id, value) => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);
        const calls = list.mock.calls.length;

        await choose(fixture, id, value);

        expect(list).toHaveBeenCalledTimes(calls);
        expect(control(fixture, id).getAttribute('aria-invalid')).toBe('true');
      });

      it.each([
        ['filter-duration-min', '5'],
        ['filter-duration-max', '60'],
        ['filter-points-min', '1'],
        ['filter-points-max', '50'],
      ])('accepts %s at %s, the edge of the domain', async (id, value) => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);
        const calls = list.mock.calls.length;

        await choose(fixture, id, value);

        expect(list).toHaveBeenCalledTimes(calls + 1);
      });

      it('writes each range as "Tous" or from its lowest to its highest value', async () => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);
        expect(textOf(fixture, 'filter-duration-value')).toBe('Tous');

        await choose(fixture, 'filter-duration-min', '15');
        expect(textOf(fixture, 'filter-duration-value')).toBe('15 → 60');

        await choose(fixture, 'filter-points-max', '20');
        expect(textOf(fixture, 'filter-points-value')).toBe('1 → 20');
      });

      it('counts on its button the ranges that filter the list', async () => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await click(fixture, 'filter-type-MCQ');
        await openAdvanced(fixture);
        await choose(fixture, 'filter-duration-min', '10');
        await choose(fixture, 'filter-duration-max', '30');
        await choose(fixture, 'filter-points-min', '5');

        expect(textOf(fixture, 'filter-advanced-count')).toBe('2');
      });

      it('keeps its values once closed and reopened', async () => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);
        await choose(fixture, 'filter-points-min', '5');

        await openAdvanced(fixture);
        await openAdvanced(fixture);

        expect(control<HTMLInputElement>(fixture, 'filter-points-min').value).toBe('5');
      });

      it('forgets a range never sent once closed', async () => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);
        await choose(fixture, 'filter-points-max', '10');
        await choose(fixture, 'filter-points-min', '30');

        await openAdvanced(fixture);
        await openAdvanced(fixture);

        expect(control<HTMLInputElement>(fixture, 'filter-points-min').value).toBe('');
        expect(control<HTMLInputElement>(fixture, 'filter-points-max').value).toBe('10');
      });

      it('still filters by theme and type, without the range never sent', async () => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await openAdvanced(fixture);
        await choose(fixture, 'filter-points-min', '99');

        await click(fixture, 'filter-type-SPEED');
        expect(list).toHaveBeenLastCalledWith(1, { type: 'SPEED' });

        await openAdvanced(fixture);
        await choose(fixture, 'filter-points-min', '99');
        await choose(fixture, 'filter-theme', 'theme-1');
        expect(list).toHaveBeenLastCalledWith(1, { type: 'SPEED', themeId: 'theme-1' });
      });

      it('empties its three ranges on its "Réinitialiser", keeping theme and type', async () => {
        const fixture = render(of(questionsOf([mcq])));
        await fixture.whenStable();
        await click(fixture, 'filter-type-SPEED');
        await openAdvanced(fixture);
        await choose(fixture, 'filter-level-min', '2');
        await choose(fixture, 'filter-duration-max', '30');
        await choose(fixture, 'filter-points-min', '5');

        await click(fixture, 'filter-popover-reset');

        expect(list).toHaveBeenLastCalledWith(1, { type: 'SPEED' });
        expect(control<HTMLInputElement>(fixture, 'filter-duration-max').value).toBe('');
        expect(popover(fixture)).not.toBeNull();
      });
    });
  });
});
