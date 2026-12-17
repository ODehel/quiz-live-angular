import { TestBed } from '@angular/core/testing';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { QuestionLine } from './question-line';

describe('QuestionLine', () => {
  const render = (title: string) => {
    stubIconIn(QuestionLine);
    const fixture = TestBed.createComponent(QuestionLine);
    fixture.componentRef.setInput('title', title);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  // Le titre passe de 20 à 18 px au-delà d'environ 120 caractères (CA-73) ; seuil fixé à 120 par l'agent.
  it.each([
    [120, false],
    [121, true],
    [250, true],
  ])('marks a title of %i characters as long = %s (CA-73)', (length, long) => {
    const host = render('x'.repeat(length));

    expect(host.hasAttribute('data-long')).toBe(long);
  });
});
