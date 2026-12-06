import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ToastService } from '../../core/toast/toast.service';
import { QuestionService, QuizBankQuestion } from '../questions/question.service';
import { QuizForm } from './quiz-form';
import { QuizService } from './quiz.service';

describe('QuizForm', () => {
  type Bank = { questions: QuizBankQuestion[]; total: number };

  // Une question de la banque : le rang donne l'identifiant et le titre, le reste est sans importance sauf quand un test le fixe.
  const question = (rank: number, overrides: Partial<QuizBankQuestion> = {}): QuizBankQuestion => ({
    id: `question-${rank}`,
    title: `Question ${rank}`,
    type: 'MCQ',
    level: 3,
    ...overrides,
  });
  const bankOf = (count: number): Bank => ({ questions: Array.from({ length: count }, (_, index) => question(index + 1)), total: count });

  let listForQuiz: ReturnType<typeof vi.fn<QuestionService['listForQuiz']>>;
  let create: ReturnType<typeof vi.fn<QuizService['create']>>;
  let navigate: ReturnType<typeof vi.fn>;
  let addToast: ReturnType<typeof vi.fn>;

  const render = (bank: Observable<Bank> = of(bankOf(12))) => {
    listForQuiz = vi.fn<QuestionService['listForQuiz']>(() => bank);
    create = vi.fn<QuizService['create']>(() => new Promise<never>(() => {}));
    addToast = vi.fn(() => true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: QuestionService, useValue: { listForQuiz } },
        { provide: QuizService, useValue: { create } },
        { provide: ToastService, useValue: { add: addToast } },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return TestBed.createComponent(QuizForm);
  };

  const element = (fixture: ComponentFixture<QuizForm>) => fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(fixture: ComponentFixture<QuizForm>, testId: string) =>
    element(fixture).querySelector<T>(`[data-testid="${testId}"]`);

  describe('opening (CA-1)', () => {
    it('asks the hub for the questions once, and shows "Chargement..." instead of the form until they arrive', async () => {
      const bank = new Subject<Bank>();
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

  describe('available questions (CA-6)', () => {
    const rows = (fixture: ComponentFixture<QuizForm>) => Array.from(element(fixture).querySelectorAll<HTMLElement>('[data-testid="bank-question"]'));
    const within = (row: HTMLElement, testId: string) => row.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

    it('lists every question the hub gave, in its order, one unchecked checkbox labelled by the title each', async () => {
      const fixture = render(of({ questions: [question(3), question(2), question(1)], total: 3 }));

      await fixture.whenStable();

      expect(rows(fixture).map(row => within(row, 'bank-title')?.textContent?.trim())).toEqual(['Question 3', 'Question 2', 'Question 1']);
      expect(rows(fixture).map(row => within(row, 'bank-checkbox') as HTMLInputElement).map(box => box.checked)).toEqual([false, false, false]);
      expect(rows(fixture)[0].querySelector('label')?.contains(within(rows(fixture)[0], 'bank-checkbox'))).toBe(true);
    });

    it('shows the type of each question, and its level as filled dots', async () => {
      const fixture = render(of({ questions: [question(1, { type: 'SPEED', level: 4 }), question(2, { type: 'MCQ', level: 1 })], total: 2 }));

      await fixture.whenStable();

      const [speed, mcq] = rows(fixture);
      expect(within(speed, 'bank-type')?.textContent?.trim()).toBe('SPEED');
      expect(within(mcq, 'bank-type')?.textContent?.trim()).toBe('MCQ');
      const filled = (row: HTMLElement) => Array.from(row.querySelectorAll('[data-testid="level-dot"]')).map(dot => dot.classList.contains('filled'));
      expect(filled(speed)).toEqual([true, true, true, true, false]);
      expect(filled(mcq)).toEqual([true, false, false, false, false]);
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

  describe('when the questions cannot be read (CA-4)', () => {
    it('goes back to the list of the quizzes with an error toast, and never shows the form', async () => {
      const fixture = render(throwError(() => new Error('hub down')));

      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/quizzes']);
      expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Les questions n\'ont pas pu être chargées', type: 'error', duration: 4000 });
      expect(find(fixture, 'name-input')).toBeNull();
    });
  });
});
