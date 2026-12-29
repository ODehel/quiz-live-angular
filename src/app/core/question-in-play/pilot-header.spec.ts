import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { QuestionType } from '../questions/question.service';
import { PilotHeader } from './pilot-header';
import { QuestionStatus } from './question-status';

describe('PilotHeader', () => {
  type Inputs = { questionType: QuestionType; questionIndex: number | null; total: number | null; theme?: string | null; points?: number | null; status: QuestionStatus };

  // La troisième question d'un quiz de cinq, un MCQ ouvert, par défaut.
  const render = (inputs: Partial<Inputs> = {}) => {
    stubIconIn(PilotHeader);
    const fixture = TestBed.createComponent(PilotHeader);
    Object.entries({ questionType: 'MCQ', questionIndex: 2, total: 5, status: 'QUESTION_OPEN', ...inputs }).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.detectChanges();
    return fixture;
  };
  const element = (fixture: ComponentFixture<PilotHeader>) => fixture.nativeElement as HTMLElement;
  const textOf = (fixture: ComponentFixture<PilotHeader>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ').trim();
  // Les icônes dessinées dans un élément, dans l'ordre, par leur nom Lucide.
  const iconsIn = (fixture: ComponentFixture<PilotHeader>, selector: string) =>
    fixture.debugElement.query(By.css(selector))?.queryAll(By.directive(IconStub))
      .map(icon => ({ name: (icon.componentInstance as IconStub).name(), size: (icon.componentInstance as IconStub).size() }));
  const dotsOf = (fixture: ComponentFixture<PilotHeader>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="progress-dot"]')).map(dot => dot.getAttribute('data-state'));

  it('shows no progress for a question outside a quiz (US-ANG-003 CA-52)', () => {
    const fixture = render({ questionIndex: null, total: null });

    expect(textOf(fixture, 'question-progress')).toBeUndefined();
  });

  describe('the type of the question (CA-51, CA-52)', () => {
    it.each([
      ['MCQ' as const, 'MCQ', 'list'],
      ['SPEED' as const, 'SPEED', 'zap'],
    ])('tags a %s question "%s", with the icon %s', (questionType, tag, icon) => {
      const fixture = render({ questionType });

      expect(textOf(fixture, 'type-tag')).toBe(tag);
      expect(iconsIn(fixture, '[data-testid="type-tag"]')).toEqual([{ name: icon, size: 11 }]);
    });

    it.each([
      ['MCQ' as const],
      ['SPEED' as const],
    ])('colours its top edge after the type of the question: %s', questionType => {
      const fixture = render({ questionType });

      expect(element(fixture).getAttribute('data-type')).toBe(questionType);
    });
  });

  describe('the progression over the quiz (CA-51)', () => {
    it('shows "Question N / M": the hub counts from 0, the master from 1', () => {
      expect(textOf(render({ questionIndex: 2, total: 5 }), 'question-progress')).toBe('Question 3 / 5');
    });

    it('shows one dot per question of the quiz: played ones full, the current one pulsing, the coming ones grey', () => {
      expect(dotsOf(render({ questionIndex: 2, total: 5 }))).toEqual(['completed', 'completed', 'current', 'future', 'future']);
    });

    it.each([
      [0, 1, ['current']],
      [0, 3, ['current', 'future', 'future']],
      [3, 4, ['completed', 'completed', 'completed', 'current']],
    ])('puts the current dot at the index of the question: question %i of a quiz of %i', (questionIndex, total, dots) => {
      expect(dotsOf(render({ questionIndex, total }))).toEqual(dots);
    });

    it.each([
      ['QUESTION_TITLE' as const, true],
      ['QUESTION_OPEN' as const, true],
      ['QUESTION_BUZZED' as const, false],
      ['QUESTION_CLOSED' as const, false],
    ])('makes the dot of the current question pulse while the question is played, and stand still once it is frozen: %s, pulsing %s (decision of Olivier, 5)', (status, pulsing) => {
      const fixture = render({ questionIndex: 1, total: 3, status });

      const pulsingDots = Array.from(element(fixture).querySelectorAll('[data-testid="progress-dot"]')).map(dot => dot.hasAttribute('data-pulsing'));
      expect(pulsingDots).toEqual([false, pulsing, false]);
    });

    it('shows a single dash, without dots, while the total of the quiz is not known (decision #260)', () => {
      const fixture = render({ questionIndex: 2, total: null });

      expect(textOf(fixture, 'question-progress')).toBe('—');
      expect(dotsOf(fixture)).toEqual([]);
    });

    it('keeps one dot per question however long the quiz, the dots going to the line when needed (decision of Olivier, 2)', () => {
      expect(dotsOf(render({ questionIndex: 0, total: 40 }))).toHaveLength(40);
    });
  });

  describe('the theme and the points of the question (CA-51, CA-53)', () => {
    it('tags the theme of the question after its type, and shows its points as "+P"', () => {
      const fixture = render({ theme: 'Géographie', points: 12 });

      expect(textOf(fixture, 'theme-tag')).toBe('Géographie');
      expect(textOf(fixture, 'points')).toBe('+12');
    });

    it('shows neither the theme nor the points while they are not known: nothing is made up', () => {
      const fixture = render({ theme: null, points: null });

      expect(textOf(fixture, 'theme-tag')).toBeUndefined();
      expect(textOf(fixture, 'points')).toBeUndefined();
    });
  });

  describe('a corrected question (CA-52)', () => {
    it('adds the tag "Corrigée", with the icon check, after the theme, and turns its top edge green', () => {
      const fixture = render({ theme: 'Géographie', status: 'QUESTION_CLOSED' });

      const tags = Array.from(element(fixture).querySelectorAll('.tag-pilotage')).map(tag => tag.textContent?.trim());
      expect(tags).toEqual(['MCQ', 'Géographie', 'Corrigée']);
      expect(iconsIn(fixture, '[data-testid="corrected-tag"]')).toEqual([{ name: 'check', size: 11 }]);
      expect(element(fixture).getAttribute('data-corrected')).toBe('true');
    });

    it('has no tag "Corrigée" while the question is played', () => {
      const fixture = render({ status: 'QUESTION_OPEN' });

      expect(textOf(fixture, 'corrected-tag')).toBeUndefined();
      expect(element(fixture).hasAttribute('data-corrected')).toBe(false);
    });
  });
});
