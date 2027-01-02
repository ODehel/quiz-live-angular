import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { MockInstance } from 'vitest';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { ToastService } from '../../core/toast/toast.service';
import { TIMER } from '../../core/timer/timer';
import { QuestionService, QuizBankQuestion } from '../../core/questions/question.service';
import { ThemeList, ThemeService } from '../../core/themes/theme.service';
import { QuizForm } from './quiz-form';
import { QuizDetail, QuizService } from '../../core/quizzes/quiz.service';

describe('QuizForm', () => {
  // Une question de la banque : le rang donne l'identifiant et le titre, le reste est sans importance sauf quand un test le fixe.
  const question = (rank: number, overrides: Partial<QuizBankQuestion> = {}): QuizBankQuestion => ({
    id: `question-${rank}`,
    themeId: 'theme-1',
    title: `Question ${rank}`,
    type: 'MCQ',
    level: 3,
    ...overrides,
  });
  const themeList: ThemeList = {
    themes: [
      { id: 'theme-1', name: 'Géographie', createdAt: '2026-10-01T00:00:00.000Z', lastUpdatedAt: null },
      { id: 'theme-2', name: 'Musique', createdAt: '2026-10-01T00:00:00.000Z', lastUpdatedAt: null },
    ],
    total: 2,
  };
  const bankOf = (count: number): QuizBankQuestion[] => Array.from({ length: count }, (_, index) => question(index + 1));

  let listForQuiz: ReturnType<typeof vi.fn<QuestionService['listForQuiz']>>;
  let create: ReturnType<typeof vi.fn<QuizService['create']>>;
  let update: ReturnType<typeof vi.fn<QuizService['update']>>;
  let getById: ReturnType<typeof vi.fn<QuizService['getById']>>;
  let listThemes: ReturnType<typeof vi.fn<ThemeService['list']>>;
  let navigate: ReturnType<typeof vi.fn>;
  let addToast: MockInstance<ToastService['add']>;

  // `edit` ouvre le formulaire sur `/content/quizzes/:id` ; sans lui, c'est la création.
  const render = (bank: Observable<QuizBankQuestion[]> = of(bankOf(12)), edit?: { id: string; quiz: Observable<QuizDetail> }, themes: Observable<ThemeList> = of(themeList)) => {
    listThemes = vi.fn<ThemeService['list']>(() => themes);
    listForQuiz = vi.fn<QuestionService['listForQuiz']>(() => bank);
    create = vi.fn<QuizService['create']>(() => new Promise<never>(() => {}));
    update = vi.fn<QuizService['update']>(() => new Promise<never>(() => {}));
    getById = vi.fn<QuizService['getById']>(() => edit?.quiz ?? NEVER);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: QuestionService, useValue: { listForQuiz } },
        { provide: ThemeService, useValue: { list: listThemes } },
        { provide: QuizService, useValue: { create, update, getById } },
        { provide: TIMER, useValue: { schedule: vi.fn() } },
        ...(edit ? [{ provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: edit.id }) } } }] : []),
      ],
    });
    addToast = vi.spyOn(TestBed.inject(ToastService), 'add');
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return TestBed.createComponent(QuizForm);
  };

  const element = (fixture: ComponentFixture<QuizForm>) => fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(fixture: ComponentFixture<QuizForm>, testId: string) =>
    element(fixture).querySelector<T>(`[data-testid="${testId}"]`);

  const chooseFirst = async (fixture: ComponentFixture<QuizForm>, count: number) => {
    const boxes = element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]');
    for (let index = 0; index < count; index++) boxes[index].click();
    await fixture.whenStable();
  };
  const fillName = async (fixture: ComponentFixture<QuizForm>, text: string) => {
    const input = find<HTMLInputElement>(fixture, 'name-input') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const submit = async (fixture: ComponentFixture<QuizForm>) => {
    find(fixture, 'submit-quiz')?.click();
    await fixture.whenStable();
  };

  describe('opening (CA-1)', () => {
    it('asks the hub for the questions once, and shows "Chargement..." instead of the form until they arrive', async () => {
      const bank = new Subject<QuizBankQuestion[]>();
      const fixture = render(bank);

      await fixture.whenStable();

      expect(listForQuiz).toHaveBeenCalledTimes(1);
      expect(find(fixture, 'quiz-form-loading')?.textContent?.trim()).toBe('Chargement...');
      expect(find(fixture, 'name-input')).toBeNull();

      bank.next(bankOf(12));
      await fixture.whenStable();

      expect(find(fixture, 'quiz-form-loading')).toBeNull();
      expect(find<HTMLInputElement>(fixture, 'name-input')?.value).toBe('');
    });
  });

  it('sets both of its column titles with its own bank-title class, out of reach of the global panel title', async () => {
    const fixture = render();

    await fixture.whenStable();

    const titles = Array.from(element(fixture).querySelectorAll('h2'));
    expect(titles.map(title => title.className)).toEqual(['bank-title', 'bank-title']);
  });

  describe('available questions (CA-6)', () => {
    const rows = (fixture: ComponentFixture<QuizForm>) => Array.from(element(fixture).querySelectorAll<HTMLElement>('[data-testid="bank-question"]'));
    const within = (row: HTMLElement, testId: string) => row.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

    it('lists every question the hub gave, in its order, one unchecked checkbox labelled by the title each', async () => {
      const fixture = render(of([question(3), question(2), question(1)]));

      await fixture.whenStable();

      expect(rows(fixture).map(row => within(row, 'bank-title')?.textContent?.trim())).toEqual(['Question 3', 'Question 2', 'Question 1']);
      expect(rows(fixture).map(row => within(row, 'bank-checkbox') as HTMLInputElement).map(box => box.checked)).toEqual([false, false, false]);
      expect(rows(fixture)[0].querySelector('label')?.contains(within(rows(fixture)[0], 'bank-checkbox'))).toBe(true);
    });

    it('shows the type of each question, and its level as filled dots', async () => {
      const fixture = render(of([question(1, { type: 'SPEED', level: 4 }), question(2, { type: 'MCQ', level: 1 })]));

      await fixture.whenStable();

      const [speed, mcq] = rows(fixture);
      expect(within(speed, 'bank-type')?.textContent?.trim()).toBe('SPEED');
      expect(within(mcq, 'bank-type')?.textContent?.trim()).toBe('MCQ');
      const filled = (row: HTMLElement) => Array.from(row.querySelectorAll('[data-testid="level-dot"]')).map(dot => dot.classList.contains('filled'));
      expect(filled(speed)).toEqual([true, true, true, true, false]);
      expect(filled(mcq)).toEqual([true, false, false, false, false]);
    });
  });

  describe('filtering the available questions (CA-31)', () => {
    const mixed = () => [
      question(1, { themeId: 'theme-1', type: 'MCQ' }),
      question(2, { themeId: 'theme-2', type: 'SPEED' }),
      question(3, { themeId: 'theme-2', type: 'MCQ' }),
    ];
    const titles = (fixture: ComponentFixture<QuizForm>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="bank-title"]')).map(title => title.textContent);
    const chooseTheme = async (fixture: ComponentFixture<QuizForm>, themeId: string) => {
      const select = find<HTMLSelectElement>(fixture, 'bank-filter-theme') as HTMLSelectElement;
      select.value = themeId;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const chooseType = async (fixture: ComponentFixture<QuizForm>, testId: string) => {
      find(fixture, testId)?.click();
      await fixture.whenStable();
    };

    it('reads the themes once and offers "Tous les thèmes" then each theme by name', async () => {
      const fixture = render(of(mixed()));

      await fixture.whenStable();

      const options = Array.from(find<HTMLSelectElement>(fixture, 'bank-filter-theme')?.options ?? []);
      expect(listThemes).toHaveBeenCalledTimes(1);
      expect(options.map(option => [option.value, option.textContent?.trim()])).toEqual([
        ['', 'Tous les thèmes'], ['theme-1', 'Géographie'], ['theme-2', 'Musique'],
      ]);
    });

    it('shows every question at first, with "Tous" pressed', async () => {
      const fixture = render(of(mixed()));

      await fixture.whenStable();

      expect(titles(fixture)).toEqual(['Question 1', 'Question 2', 'Question 3']);
      expect(find(fixture, 'bank-filter-type-ALL')?.getAttribute('aria-pressed')).toBe('true');
    });

    it('keeps only the questions of the chosen theme, and all of them again on "Tous les thèmes"', async () => {
      const fixture = render(of(mixed()));
      await fixture.whenStable();

      await chooseTheme(fixture, 'theme-2');
      expect(titles(fixture)).toEqual(['Question 2', 'Question 3']);

      await chooseTheme(fixture, '');
      expect(titles(fixture)).toEqual(['Question 1', 'Question 2', 'Question 3']);
    });

    it.each([
      ['bank-filter-type-MCQ', ['Question 1', 'Question 3']],
      ['bank-filter-type-SPEED', ['Question 2']],
    ])('keeps only the questions of the type of %s', async (testId, expected) => {
      const fixture = render(of(mixed()));
      await fixture.whenStable();

      await chooseType(fixture, testId);

      expect(titles(fixture)).toEqual(expected);
      expect(find(fixture, testId)?.getAttribute('aria-pressed')).toBe('true');
      expect(find(fixture, 'bank-filter-type-ALL')?.getAttribute('aria-pressed')).toBe('false');
    });

    it('combines the theme and the type', async () => {
      const fixture = render(of(mixed()));
      await fixture.whenStable();

      await chooseTheme(fixture, 'theme-2');
      await chooseType(fixture, 'bank-filter-type-MCQ');

      expect(titles(fixture)).toEqual(['Question 3']);
    });

    it('says that no question matches, without the "create one first" note', async () => {
      const fixture = render(of(mixed()));
      await fixture.whenStable();

      await chooseTheme(fixture, 'theme-1');
      await chooseType(fixture, 'bank-filter-type-SPEED');

      expect(find(fixture, 'bank-no-match')?.textContent).toContain('Aucune question ne correspond à ces filtres.');
      expect(find(fixture, 'no-questions')).toBeNull();
    });

    it('does not show that message when a question matches', async () => {
      const fixture = render(of(mixed()));

      await fixture.whenStable();

      expect(find(fixture, 'bank-no-match')).toBeNull();
    });

    it('keeps a chosen question in the quiz when a filter hides it, and ticks it again when it comes back', async () => {
      const fixture = render(of(mixed()));
      await fixture.whenStable();
      await chooseFirst(fixture, 1);

      await chooseType(fixture, 'bank-filter-type-SPEED');

      expect(element(fixture).querySelectorAll('[data-testid="selected-question"]')).toHaveLength(1);
      expect(find(fixture, 'counter')?.textContent?.trim()).toBe('1 / 10 minimum');

      await chooseType(fixture, 'bank-filter-type-ALL');
      expect(find<HTMLInputElement>(fixture, 'bank-checkbox')?.checked).toBe(true);
    });

    it('ticks the right question after a filter, not the one at the same position in the full list', async () => {
      const fixture = render(of(mixed()));
      await fixture.whenStable();
      await chooseType(fixture, 'bank-filter-type-SPEED');

      await chooseFirst(fixture, 1);

      expect(find(fixture, 'selected-title')?.textContent).toBe('Question 2');
    });

    it('still opens the form, without the theme list but with the type toggle, when the themes cannot be read', async () => {
      const fixture = render(of(mixed()), undefined, throwError(() => new HttpErrorResponse({ status: 500 })));

      await fixture.whenStable();

      expect(titles(fixture)).toEqual(['Question 1', 'Question 2', 'Question 3']);
      expect(find(fixture, 'bank-filter-theme')).toBeNull();
      expect(find(fixture, 'bank-filter-type-ALL')).not.toBeNull();
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('choosing the questions (CA-7)', () => {
    const boxes = (fixture: ComponentFixture<QuizForm>) => Array.from(element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]'));
    const toggle = async (fixture: ComponentFixture<QuizForm>, rank: number) => {
      boxes(fixture)[rank - 1].click();
      await fixture.whenStable();
    };
    const chosenTitles = (fixture: ComponentFixture<QuizForm>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="selected-title"]')).map(title => title.textContent?.trim());

    it('starts with nothing chosen', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(chosenTitles(fixture)).toEqual([]);
    });

    it('adds a checked question at the end of the quiz, in the order of the clicks, not the order of the list', async () => {
      const fixture = render();
      await fixture.whenStable();

      await toggle(fixture, 3);
      await toggle(fixture, 1);
      await toggle(fixture, 2);

      expect(chosenTitles(fixture)).toEqual(['Question 3', 'Question 1', 'Question 2']);
      expect(boxes(fixture).slice(0, 4).map(box => box.checked)).toEqual([true, true, true, false]);
    });

    it('removes an unchecked question, keeps the order of the others, and puts it back at the end when checked again', async () => {
      const fixture = render();
      await fixture.whenStable();
      await toggle(fixture, 3);
      await toggle(fixture, 1);
      await toggle(fixture, 2);

      await toggle(fixture, 1);

      expect(chosenTitles(fixture)).toEqual(['Question 3', 'Question 2']);
      expect(boxes(fixture)[0].checked).toBe(false);

      await toggle(fixture, 1);

      expect(chosenTitles(fixture)).toEqual(['Question 3', 'Question 2', 'Question 1']);
    });
  });

  describe('questions of the quiz (CA-8, CA-9)', () => {
    const rows = (fixture: ComponentFixture<QuizForm>) => Array.from(element(fixture).querySelectorAll<HTMLElement>('[data-testid="selected-question"]'));
    const within = <T extends HTMLElement>(row: HTMLElement, testId: string) => row.querySelector<T>(`[data-testid="${testId}"]`) as T;
    const titles = (fixture: ComponentFixture<QuizForm>) => rows(fixture).map(row => within(row, 'selected-title').textContent?.trim());
    const choose = async (fixture: ComponentFixture<QuizForm>, ...ranks: number[]) => {
      for (const rank of ranks) {
        element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]')[rank - 1].click();
        await fixture.whenStable();
      }
    };
    const press = async (fixture: ComponentFixture<QuizForm>, row: number, testId: string) => {
      within(rows(fixture)[row], testId).click();
      await fixture.whenStable();
    };

    it('shows the rank, the title and the type of each question, with buttons named after it', async () => {
      const fixture = render(of([question(1, { type: 'SPEED' }), question(2)]));
      await fixture.whenStable();

      await choose(fixture, 2, 1);

      const [first, second] = rows(fixture);
      expect([within(first, 'selected-rank').textContent?.trim(), within(second, 'selected-rank').textContent?.trim()]).toEqual(['1', '2']);
      expect([within(first, 'selected-title').textContent?.trim(), within(first, 'selected-type').textContent?.trim()]).toEqual(['Question 2', 'MCQ']);
      expect(within(second, 'selected-type').textContent?.trim()).toBe('SPEED');
      expect(['move-up', 'move-down', 'remove'].map(testId => within(first, testId).getAttribute('aria-label'))).toEqual(['Monter Question 2', 'Descendre Question 2', 'Retirer Question 2']);
    });

    it('disables "↑" on the first row and "↓" on the last one, and nothing else', async () => {
      const fixture = render();
      await fixture.whenStable();

      await choose(fixture, 1, 2, 3);

      const state = (testId: string) => rows(fixture).map(row => within<HTMLButtonElement>(row, testId).disabled);
      expect(state('move-up')).toEqual([true, false, false]);
      expect(state('move-down')).toEqual([false, false, true]);
      expect(state('remove')).toEqual([false, false, false]);
    });

    it('removes a question with "Retirer" like unchecking it: the box is cleared and the others keep their order', async () => {
      const fixture = render();
      await fixture.whenStable();
      await choose(fixture, 3, 1, 2);

      await press(fixture, 1, 'remove');

      expect(titles(fixture)).toEqual(['Question 3', 'Question 2']);
      expect(element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]')[0].checked).toBe(false);
    });

    it('swaps a question with its neighbour above on "↑", and with the one below on "↓"', async () => {
      const fixture = render();
      await fixture.whenStable();
      await choose(fixture, 1, 2, 3);

      await press(fixture, 2, 'move-up');
      expect(titles(fixture)).toEqual(['Question 1', 'Question 3', 'Question 2']);

      await press(fixture, 0, 'move-down');
      expect(titles(fixture)).toEqual(['Question 3', 'Question 1', 'Question 2']);
    });
  });

  describe('counter (CA-10)', () => {
    const counter = (fixture: ComponentFixture<QuizForm>) => find(fixture, 'counter') as HTMLElement;
    const check = async (fixture: ComponentFixture<QuizForm>, count: number) => {
      const boxes = element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]');
      for (let index = 0; index < count; index++) if (!boxes[index].checked) boxes[index].click();
      await fixture.whenStable();
    };

    it('says "0 / 10 minimum", neutral, before anything is chosen', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(counter(fixture).textContent?.trim()).toBe('0 / 10 minimum');
      expect(counter(fixture).dataset['state']).toBe('neutral');
    });

    it('stays neutral up to 9 questions, and turns to success from the 10th', async () => {
      const fixture = render();
      await fixture.whenStable();

      await check(fixture, 9);
      expect([counter(fixture).textContent?.trim(), counter(fixture).dataset['state']]).toEqual(['9 / 10 minimum', 'neutral']);

      await check(fixture, 10);
      expect([counter(fixture).textContent?.trim(), counter(fixture).dataset['state']]).toEqual(['10 / 10 minimum', 'success']);
    });

    it('has no upper limit: 12 questions are still a success', async () => {
      const fixture = render();
      await fixture.whenStable();

      await check(fixture, 12);

      expect([counter(fixture).textContent?.trim(), counter(fixture).dataset['state']]).toEqual(['12 / 10 minimum', 'success']);
    });
  });

  describe('when the hub has no question (CA-5)', () => {
    it('says so, with a link to create one, and still shows "0 / 10 minimum"', async () => {
      const fixture = render(of([]));

      await fixture.whenStable();

      expect(find(fixture, 'no-questions')?.textContent).toContain('Aucune question : créez-en d\'abord');
      expect(find(fixture, 'no-questions-link')?.getAttribute('href')).toBe('/content/questions/new');
      expect(find(fixture, 'counter')?.textContent?.trim()).toBe('0 / 10 minimum');
    });

    it('says nothing of the kind when the hub has questions', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(find(fixture, 'no-questions')).toBeNull();
    });
  });

  describe('when the hub has more than 100 questions (CA-12)', () => {
    it('offers them all, and no longer speaks of the 100 most recent', async () => {
      const fixture = render(of(bankOf(101)));

      await fixture.whenStable();

      const boxes = element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]');
      expect(boxes).toHaveLength(101);
      expect(element(fixture).textContent).not.toContain('les plus récentes');

      boxes[100].click();
      await fixture.whenStable();

      expect(find(fixture, 'selected-title')?.textContent?.trim()).toBe('Question 101');
    });
  });

  describe('name (CA-14)', () => {
    const typeName = async (fixture: ComponentFixture<QuizForm>, text: string) => {
      const input = find<HTMLInputElement>(fixture, 'name-input') as HTMLInputElement;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const error = (fixture: ComponentFixture<QuizForm>) => find(fixture, 'name-error')?.textContent?.trim() ?? null;

    it('shows no message before the field is touched', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(error(fixture)).toBeNull();
    });

    it.each([
      ['Ab', 'Le nom doit faire entre 3 et 40 caractères'],
      ['abc', 'Le nom doit commencer par une majuscule'],
      ['Abc!', 'Lettres, chiffres, espaces, apostrophes et tirets seulement ; le nom finit par une lettre ou un chiffre'],
    ])('says what is wrong with %j, as soon as it is typed', async (text, message) => {
      const fixture = render();
      await fixture.whenStable();

      await typeName(fixture, text);

      expect(error(fixture)).toBe(message);
      expect(find(fixture, 'name-input')?.getAttribute('aria-invalid')).toBe('true');
    });

    it('says nothing of a valid name, and judges the name as the hub will see it, once cleaned', async () => {
      const fixture = render();
      await fixture.whenStable();

      await typeName(fixture, '  Soirée   famille ');
      expect(error(fixture)).toBeNull();

      await typeName(fixture, '  Ab ');
      expect(error(fixture)).toBe('Le nom doit faire entre 3 et 40 caractères');
    });
  });

  describe('submitting an incomplete quiz (CA-10, CA-15)', () => {
    const counterState = (fixture: ComponentFixture<QuizForm>) => find(fixture, 'counter')?.dataset['state'];

    it('shows every message at once and sends nothing when the name is empty and no question is chosen', async () => {
      const fixture = render();
      await fixture.whenStable();

      await submit(fixture);

      expect(find(fixture, 'name-error')?.textContent?.trim()).toBe('Le nom doit faire entre 3 et 40 caractères');
      expect(counterState(fixture)).toBe('error');
      expect(create).not.toHaveBeenCalled();
    });

    it('sends nothing for 9 questions with a good name, and only the counter complains', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillName(fixture, 'Soirée famille');
      await chooseFirst(fixture, 9);

      await submit(fixture);

      expect(find(fixture, 'name-error')).toBeNull();
      expect(counterState(fixture)).toBe('error');
      expect(create).not.toHaveBeenCalled();
    });

    it('sends nothing for 10 questions with a bad name, and only the name complains', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillName(fixture, 'soirée');
      await chooseFirst(fixture, 10);

      await submit(fixture);

      expect(find(fixture, 'name-error')?.textContent?.trim()).toBe('Le nom doit commencer par une majuscule');
      expect(counterState(fixture)).toBe('success');
      expect(create).not.toHaveBeenCalled();
    });

    it('turns the counter to success again as soon as the 10th question is chosen, after a refused click', async () => {
      const fixture = render();
      await fixture.whenStable();
      await chooseFirst(fixture, 9);
      await submit(fixture);

      element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]')[9].click();
      await fixture.whenStable();

      expect(counterState(fixture)).toBe('success');
    });

    it('sends nothing when the hub has no question', async () => {
      const fixture = render(of([]));
      await fixture.whenStable();
      await fillName(fixture, 'Soirée famille');

      await submit(fixture);

      expect(create).not.toHaveBeenCalled();
    });
  });

  describe('creating the quiz (CA-13, CA-16)', () => {
    // Les dix premières questions de la banque, cochées dans l'ordre donné : le 3, puis le 1, puis le 2, puis le reste.
    const chooseTen = async (fixture: ComponentFixture<QuizForm>) => {
      const boxes = element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]');
      for (const rank of [3, 1, 2, 4, 5, 6, 7, 8, 9, 10]) boxes[rank - 1].click();
      await fixture.whenStable();
    };

    it('sends the cleaned name and the ids in the order of the quiz, and nothing else', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillName(fixture, '  Soirée   famille ');
      await chooseTen(fixture);

      await submit(fixture);

      expect(create).toHaveBeenCalledExactlyOnceWith({
        name: 'Soirée famille',
        question_ids: ['question-3', 'question-1', 'question-2', 'question-4', 'question-5', 'question-6', 'question-7', 'question-8', 'question-9', 'question-10'],
      });
    });

    it('goes back to the list with the toast "Quiz créé" once the hub accepted it, and not before', async () => {
      const fixture = render();
      let accept: () => void = () => {};
      create.mockReturnValue(new Promise<void>(resolve => accept = resolve));
      await fixture.whenStable();
      await fillName(fixture, 'Soirée famille');
      await chooseTen(fixture);

      await submit(fixture);
      expect(navigate).not.toHaveBeenCalled();
      expect(addToast).not.toHaveBeenCalled();

      accept();
      await fixture.whenStable();

      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Quiz créé', type: 'success', duration: 4000 });
      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/quizzes']);
    });
  });

  describe('when the hub refuses the quiz (CA-17 to CA-19)', () => {
    const refusal = (status: number, code: string) => new HttpErrorResponse({ status, error: { status, error: code, message: 'x' } });
    const refused = async (error: unknown) => {
      const fixture = render();
      create.mockRejectedValue(error);
      await fixture.whenStable();
      await fillName(fixture, 'Soirée famille');
      await chooseFirst(fixture, 10);
      await submit(fixture);
      return fixture;
    };

    it('says "Ce nom existe déjà" under the name on QUIZ_ALREADY_EXISTS, without toast nor navigation', async () => {
      const fixture = await refused(refusal(409, 'QUIZ_ALREADY_EXISTS'));

      expect(find(fixture, 'name-error')?.textContent?.trim()).toBe('Ce nom existe déjà');
      expect(find(fixture, 'name-input')?.getAttribute('aria-invalid')).toBe('true');
      expect(addToast).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('takes "Ce nom existe déjà" back at the next keystroke in the name', async () => {
      const fixture = await refused(refusal(409, 'QUIZ_ALREADY_EXISTS'));

      await fillName(fixture, 'Soirée famille 2');

      expect(find(fixture, 'name-error')).toBeNull();
    });

    it('reads the code of the refusal in its body, not the status: a 409 of another kind is a server error', async () => {
      const fixture = await refused(refusal(409, 'SOMETHING_ELSE'));

      expect(find(fixture, 'name-error')).toBeNull();
      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Erreur serveur, réessayez', type: 'error', duration: 4000 });
    });

    it('asks to reload the page on QUESTION_NOT_FOUND, keeps the form open and does not read the list again', async () => {
      const fixture = await refused(refusal(404, 'QUESTION_NOT_FOUND'));

      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Une question du quiz n\'existe plus, rechargez la page', type: 'error', duration: 4000 });
      expect(navigate).not.toHaveBeenCalled();
      expect(listForQuiz).toHaveBeenCalledTimes(1);
      expect(find(fixture, 'name-input')).not.toBeNull();
    });

    it.each([
      ['a 400', new HttpErrorResponse({ status: 400, error: { status: 400, error: 'UNKNOWN_FIELDS', message: 'x' } })],
      ['a 500', new HttpErrorResponse({ status: 500 })],
      ['a network failure', new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') })],
    ])('says "Erreur serveur, réessayez" on %s, keeps the form open with nothing lost', async (_, error) => {
      const fixture = await refused(error);

      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Erreur serveur, réessayez', type: 'error', duration: 4000 });
      expect(navigate).not.toHaveBeenCalled();
      expect(find<HTMLInputElement>(fixture, 'name-input')?.value).toBe('Soirée famille');
      expect(find(fixture, 'counter')?.textContent?.trim()).toBe('10 / 10 minimum');
    });
  });

  describe('one sending at a time (CA-20)', () => {
    it('does not send a second quiz while the first is on its way', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillName(fixture, 'Soirée famille');
      await chooseFirst(fixture, 10);

      await submit(fixture);
      await submit(fixture);

      expect(create).toHaveBeenCalledTimes(1);
    });

    it('sends again after a refusal, the user having been told to retry', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillName(fixture, 'Soirée famille');
      await chooseFirst(fixture, 10);
      create.mockRejectedValueOnce(new HttpErrorResponse({ status: 500 }));

      await submit(fixture);
      await submit(fixture);

      expect(create).toHaveBeenCalledTimes(2);
    });
  });

  describe('cancelling (CA-25)', () => {
    it('asks for the list of the quizzes, with no request and no toast: the exit guard does the rest (CA-30)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillName(fixture, 'Soirée famille');
      await chooseFirst(fixture, 10);

      find(fixture, 'cancel-quiz')?.click();
      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/quizzes']);
      expect(create).not.toHaveBeenCalled();
      expect(addToast).not.toHaveBeenCalled();
    });
  });

  describe('unsaved changes (CA-30)', () => {
    const detail: QuizDetail = { name: 'Soirée famille', question_ids: ['question-3', 'question-1', 'question-2'] };
    const hasChanges = (fixture: ComponentFixture<QuizForm>) => fixture.componentInstance.unsavedChanges.exist();

    it.each([
      { mode: 'a new quiz', edit: undefined },
      { mode: 'a quiz just read', edit: { id: 'quiz-1', quiz: of(detail) } },
    ])('has none on $mode', async ({ edit }) => {
      const fixture = render(undefined, edit);
      await fixture.whenStable();

      expect(hasChanges(fixture)).toBe(false);
    });

    it.each<{ change: string; make: (fixture: ComponentFixture<QuizForm>) => Promise<void> }>([
      { change: 'the name', make: fixture => fillName(fixture, 'Soirée amis') },
      { change: 'the chosen questions', make: fixture => chooseFirst(fixture, 1) },
      { change: 'their order', make: async fixture => { find(fixture, 'move-down')?.click(); await fixture.whenStable(); } },
    ])('has some once $change changed', async ({ make }) => {
      const fixture = render(undefined, { id: 'quiz-1', quiz: of(detail) });
      await fixture.whenStable();

      await make(fixture);

      expect(hasChanges(fixture)).toBe(true);
    });

    it.each([
      { outcome: 'none once the hub has saved the quiz', answer: () => Promise.resolve(), expected: false },
      { outcome: 'some still when the hub refuses it', answer: () => Promise.reject(new HttpErrorResponse({ status: 500 })), expected: true },
    ])('has $outcome', async ({ answer, expected }) => {
      const fixture = render();
      await fixture.whenStable();
      await fillName(fixture, 'Soirée famille');
      await chooseFirst(fixture, 10);
      create.mockImplementation(answer);

      await submit(fixture);

      expect(hasChanges(fixture)).toBe(expected);
    });

    it('is saved before the form asks for the list, so that the exit guard lets it go', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillName(fixture, 'Soirée famille');
      await chooseFirst(fixture, 10);
      create.mockResolvedValue(undefined);
      const atNavigation: boolean[] = [];
      navigate.mockImplementation(async () => { atNavigation.push(hasChanges(fixture)); return true; });

      await submit(fixture);

      expect(atNavigation).toEqual([false]);
    });
  });

  describe('when the questions cannot be read (CA-4)', () => {
    it('goes back to the list of the quizzes with an error toast, and never shows the form', async () => {
      const fixture = render(throwError(() => new Error('hub down')));

      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/quizzes']);
      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Les questions n\'ont pas pu être chargées', type: 'error', duration: 4000 });
      expect(find(fixture, 'name-input')).toBeNull();
    });
  });

  describe('opening in edit mode (CA-2)', () => {
    const detail: QuizDetail = { name: 'Soirée famille', question_ids: ['question-3', 'question-1', 'question-2'] };
    const chosenTitles = (fixture: ComponentFixture<QuizForm>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="selected-title"]')).map(title => title.textContent?.trim());

    it('reads the quiz by its id and the questions, both at once, and shows "Chargement..." until both have arrived', async () => {
      const quiz = new Subject<QuizDetail>();
      const bank = new Subject<QuizBankQuestion[]>();
      const fixture = render(bank, { id: 'quiz-1', quiz });

      await fixture.whenStable();

      expect(getById).toHaveBeenCalledExactlyOnceWith('quiz-1');
      expect(listForQuiz).toHaveBeenCalledTimes(1);
      expect(find(fixture, 'quiz-form-loading')).not.toBeNull();

      bank.next(bankOf(12));
      bank.complete();
      await fixture.whenStable();
      expect(find(fixture, 'quiz-form-loading')).not.toBeNull();
      expect(find(fixture, 'name-input')).toBeNull();

      quiz.next(detail);
      quiz.complete();
      await fixture.whenStable();
      expect(find(fixture, 'quiz-form-loading')).toBeNull();
      expect(find(fixture, 'name-input')).not.toBeNull();
    });

    it('fills in the name of the quiz, and the questions in the order of the quiz, their boxes checked', async () => {
      const fixture = render(of(bankOf(12)), { id: 'quiz-1', quiz: of(detail) });

      await fixture.whenStable();

      expect(find<HTMLInputElement>(fixture, 'name-input')?.value).toBe('Soirée famille');
      expect(chosenTitles(fixture)).toEqual(['Question 3', 'Question 1', 'Question 2']);
      expect(Array.from(element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]')).slice(0, 4).map(box => box.checked)).toEqual([true, true, true, false]);
      expect(find(fixture, 'counter')?.textContent?.trim()).toBe('3 / 10 minimum');
      expect(find(fixture, 'name-error')).toBeNull();
    });
  });

  describe('when the quiz cannot be read (CA-3)', () => {
    it.each([
      ['a 404', new HttpErrorResponse({ status: 404, error: { status: 404, error: 'NOT_FOUND', message: 'x' } })],
      ['a 400 INVALID_UUID', new HttpErrorResponse({ status: 400, error: { status: 400, error: 'INVALID_UUID', message: 'x' } })],
      ['a 500', new HttpErrorResponse({ status: 500 })],
    ])('goes back to the list of the quizzes with "Le quiz n\'a pas pu être ouvert" on %s, and never shows a form', async (_, error) => {
      const fixture = render(of(bankOf(12)), { id: 'quiz-1', quiz: throwError(() => error) });

      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/quizzes']);
      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Le quiz n\'a pas pu être ouvert', type: 'error', duration: 4000 });
      expect(find(fixture, 'name-input')).toBeNull();
    });
  });

  describe('when the questions cannot be read while editing (CA-4)', () => {
    it('says the questions could not be loaded, not that the quiz could not be opened, and never shows the form', async () => {
      const fixture = render(throwError(() => new Error('hub down')), { id: 'quiz-1', quiz: of({ name: 'Soirée famille', question_ids: [] }) });

      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/quizzes']);
      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Les questions n\'ont pas pu être chargées', type: 'error', duration: 4000 });
      expect(find(fixture, 'name-input')).toBeNull();
    });
  });

  describe('a question of the quiz the hub did not list (CA-11)', () => {
    const outside = 'Question introuvable';
    const detail: QuizDetail = { name: 'Soirée famille', question_ids: ['question-1', 'question-999', 'question-2'] };
    const rows = (fixture: ComponentFixture<QuizForm>) => Array.from(element(fixture).querySelectorAll<HTMLElement>('[data-testid="selected-question"]'));
    const titles = (fixture: ComponentFixture<QuizForm>) => rows(fixture).map(row => row.querySelector('[data-testid="selected-title"]')?.textContent?.trim());
    const press = async (fixture: ComponentFixture<QuizForm>, row: number, testId: string) => {
      rows(fixture)[row].querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
      await fixture.whenStable();
    };

    it('stays in the questions of the quiz, at its place, as "Question introuvable", counted, with its three buttons', async () => {
      const fixture = render(of(bankOf(12)), { id: 'quiz-1', quiz: of(detail) });

      await fixture.whenStable();

      expect(titles(fixture)).toEqual(['Question 1', outside, 'Question 2']);
      expect(find(fixture, 'counter')?.textContent?.trim()).toBe('3 / 10 minimum');
      const buttons = ['move-up', 'move-down', 'remove'].map(testId => rows(fixture)[1].querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`));
      expect(buttons.map(button => button?.getAttribute('aria-label'))).toEqual([`Monter ${outside}`, `Descendre ${outside}`, `Retirer ${outside}`]);
      expect(buttons.map(button => button?.disabled)).toEqual([false, false, false]);
    });

    it('moves with "↑" and "↓" like any other question', async () => {
      const fixture = render(of(bankOf(12)), { id: 'quiz-1', quiz: of(detail) });
      await fixture.whenStable();

      await press(fixture, 1, 'move-up');
      expect(titles(fixture)).toEqual([outside, 'Question 1', 'Question 2']);

      await press(fixture, 0, 'move-down');
      expect(titles(fixture)).toEqual(['Question 1', outside, 'Question 2']);
    });

    it('is removed by "Retirer", and only then', async () => {
      const fixture = render(of(bankOf(12)), { id: 'quiz-1', quiz: of(detail) });
      await fixture.whenStable();

      await press(fixture, 1, 'remove');

      expect(titles(fixture)).toEqual(['Question 1', 'Question 2']);
    });
  });

  describe('saving the quiz being edited (CA-15, CA-21, CA-22)', () => {
    const ids = ['question-3', 'question-1', 'question-999', 'question-2', 'question-4', 'question-5', 'question-6', 'question-7', 'question-8', 'question-9'];
    const opened = async (quiz: QuizDetail = { name: 'Soirée famille', question_ids: ids }) => {
      const fixture = render(of(bankOf(12)), { id: 'quiz-1', quiz: of(quiz) });
      await fixture.whenStable();
      return fixture;
    };

    it('reads "Enregistrer les modifications" on the button', async () => {
      const fixture = await opened();

      expect(find(fixture, 'submit-quiz')?.textContent?.trim()).toBe('Enregistrer les modifications');
    });

    it('sends the whole quiz to its id, with the cleaned name and the ids in the order of the quiz, the question beyond the page included, and no id of the quiz', async () => {
      const fixture = await opened();
      await fillName(fixture, '  Soirée   des  amis ');

      await submit(fixture);

      expect(update).toHaveBeenCalledExactlyOnceWith('quiz-1', { name: 'Soirée des amis', question_ids: ids });
      expect(create).not.toHaveBeenCalled();
    });

    it('sends the quiz even when nothing was changed', async () => {
      const fixture = await opened();

      await submit(fixture);

      expect(update).toHaveBeenCalledExactlyOnceWith('quiz-1', { name: 'Soirée famille', question_ids: ids });
    });

    it('validates before any request, like the creation: a name gone bad or fewer than 10 questions send nothing', async () => {
      const fixture = await opened();
      await fillName(fixture, 'soirée');
      await submit(fixture);
      expect(find(fixture, 'name-error')?.textContent?.trim()).toBe('Le nom doit commencer par une majuscule');

      await fillName(fixture, 'Soirée famille');
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="remove"]')?.click();
      await fixture.whenStable();
      await submit(fixture);

      expect(find(fixture, 'counter')?.dataset['state']).toBe('error');
      expect(update).not.toHaveBeenCalled();
    });

    it('goes back to the list with the toast "Quiz mis à jour" once the hub accepted it, and not before', async () => {
      const fixture = await opened();
      let accept: () => void = () => {};
      update.mockReturnValue(new Promise<void>(resolve => accept = resolve));

      await submit(fixture);
      expect(navigate).not.toHaveBeenCalled();
      expect(addToast).not.toHaveBeenCalled();

      accept();
      await fixture.whenStable();

      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Quiz mis à jour', type: 'success', duration: 4000 });
      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/quizzes']);
    });
  });

  describe('when the hub refuses the quiz being edited (CA-23, CA-24)', () => {
    const refusal = (status: number, code: string) => new HttpErrorResponse({ status, error: { status, error: code, message: 'x' } });
    const refused = async (error: unknown) => {
      const ids = Array.from({ length: 10 }, (_, index) => `question-${index + 1}`);
      const fixture = render(of(bankOf(12)), { id: 'quiz-1', quiz: of({ name: 'Soirée famille', question_ids: ids }) });
      update.mockRejectedValue(error);
      await fixture.whenStable();
      await submit(fixture);
      return fixture;
    };

    it('says "Ce nom existe déjà" under the name on QUIZ_ALREADY_EXISTS, like the creation, without toast nor navigation', async () => {
      const fixture = await refused(refusal(409, 'QUIZ_ALREADY_EXISTS'));

      expect(find(fixture, 'name-error')?.textContent?.trim()).toBe('Ce nom existe déjà');
      expect(addToast).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();

      await fillName(fixture, 'Soirée famille 2');
      expect(find(fixture, 'name-error')).toBeNull();
    });

    it('asks to reload the page on QUESTION_NOT_FOUND, like the creation', async () => {
      const fixture = await refused(refusal(404, 'QUESTION_NOT_FOUND'));

      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Une question du quiz n\'existe plus, rechargez la page', type: 'error', duration: 4000 });
      expect(navigate).not.toHaveBeenCalled();
      expect(find(fixture, 'name-input')).not.toBeNull();
    });

    it.each([
      ['a 404 NOT_FOUND (quiz deleted meanwhile)', refusal(404, 'NOT_FOUND')],
      ['a 400', refusal(400, 'UNKNOWN_FIELDS')],
      ['a 500', new HttpErrorResponse({ status: 500 })],
      ['a network failure', new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') })],
    ])('says "Erreur serveur, réessayez" on %s, without navigation, the form staying open', async (_, error) => {
      const fixture = await refused(error);

      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Erreur serveur, réessayez', type: 'error', duration: 4000 });
      expect(navigate).not.toHaveBeenCalled();
      expect(find<HTMLInputElement>(fixture, 'name-input')?.value).toBe('Soirée famille');
    });

    it('does not send a second PUT while the first is on its way', async () => {
      const ids = Array.from({ length: 10 }, (_, index) => `question-${index + 1}`);
      const fixture = render(of(bankOf(12)), { id: 'quiz-1', quiz: of({ name: 'Soirée famille', question_ids: ids }) });
      await fixture.whenStable();

      await submit(fixture);
      await submit(fixture);

      expect(update).toHaveBeenCalledTimes(1);
    });
  });

  describe('linking the name to its error (US-ANG-011 CA-28)', () => {
    const typeName = async (fixture: ComponentFixture<QuizForm>, text: string) => {
      const input = find<HTMLInputElement>(fixture, 'name-input') as HTMLInputElement;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const describedBy = (fixture: ComponentFixture<QuizForm>) => find(fixture, 'name-input')?.getAttribute('aria-describedby') ?? null;

    it('points the name at its own error message, which the id resolves to in the document', async () => {
      const fixture = render();
      await fixture.whenStable();

      await typeName(fixture, 'Ab');

      const id = describedBy(fixture);
      expect(id).toBeTruthy();
      expect(element(fixture).querySelector(`[id="${id}"]`)).toBe(find(fixture, 'name-error'));
    });

    it('carries no aria-describedby while there is no message, before and after the name is typed right', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(find(fixture, 'name-input')?.hasAttribute('aria-describedby')).toBe(false);

      await typeName(fixture, 'Ab');
      await typeName(fixture, 'Soirée famille');

      expect(find(fixture, 'name-input')?.hasAttribute('aria-describedby')).toBe(false);
    });
  });

  describe('the look of the mockup (US-ANG-011 CA-29)', () => {
    it('draws each box of the bank as the square of the mockup, checked in violet', async () => {
      const fixture = render(of(bankOf(3)));

      await fixture.whenStable();

      const boxes = Array.from(element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="bank-checkbox"]'));
      expect(boxes.map(box => [box.type, box.classList.contains('choice-checkbox'), box.classList.contains('is-primary')]))
        .toEqual([['checkbox', true, true], ['checkbox', true, true], ['checkbox', true, true]]);
    });
  });
});
