import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { PilotHeader } from './pilot-header';

describe('PilotHeader', () => {
  type Inputs = { questionType: 'MCQ' | 'SPEED'; questionIndex: number; total: number | null; theme?: string | null; points?: number | null; corrected?: boolean };

  // La troisième question d'un quiz de cinq, un MCQ, par défaut.
  const render = (inputs: Partial<Inputs> = {}) => {
    stubIconIn(PilotHeader);
    const fixture = TestBed.createComponent(PilotHeader);
    Object.entries({ questionType: 'MCQ', questionIndex: 2, total: 5, ...inputs }).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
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

    it('keeps one dot per question however long the quiz, the dots going to the line when needed (decision of Olivier, 2)', () => {
      expect(dotsOf(render({ questionIndex: 0, total: 40 }))).toHaveLength(40);
    });
  });
});

