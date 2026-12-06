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
