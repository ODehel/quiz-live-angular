import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Chrono } from '../../core/question-in-play/chrono';
import { PilotHeader } from '../../core/question-in-play/pilot-header';
import { TIMER } from '../../core/timer/timer';
import { McqChoice } from '../../shared/ui/mcq-choice/mcq-choice';
import { QuestionLine } from '../../shared/ui/question-line/question-line';
import { SpeedAnswer } from '../../shared/ui/speed-answer/speed-answer';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { QuestionDraft, QuestionPreview } from './question-preview';

describe('QuestionPreview', () => {
  const MCQ: QuestionDraft = {
    type: 'MCQ', theme: 'Géographie', title: 'Quelle est la capitale de l\'Australie ?', choices: ['Sydney', 'Melbourne', 'Canberra', 'Perth'],
    correctIndex: 2, answer: '', timeLimit: 30, points: 20, hasImage: false, hasAudio: false,
  };
  const SPEED: QuestionDraft = { ...MCQ, type: 'SPEED', title: 'Qui a peint la Joconde ?', choices: ['', '', '', ''], correctIndex: null, answer: 'Léonard de Vinci' };

  let schedule: ReturnType<typeof vi.fn>;

  const render = (question: QuestionDraft) => {
    schedule = vi.fn(() => () => undefined);
    TestBed.configureTestingModule({ providers: [{ provide: TIMER, useValue: { schedule } }] });
    [QuestionPreview, PilotHeader, Chrono, QuestionLine, McqChoice, SpeedAnswer].forEach(stubIconIn);
    const fixture = TestBed.createComponent(QuestionPreview);
    fixture.componentRef.setInput('question', question);
    fixture.detectChanges();
    return fixture;
  };
  const all = (fixture: ComponentFixture<QuestionPreview>, testId: string) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`));
  const textsOf = (fixture: ComponentFixture<QuestionPreview>, testId: string) => all(fixture, testId).map(found => found.textContent!.replace(/\s+/g, ' ').trim());
  const showAfter = (fixture: ComponentFixture<QuestionPreview>) => {
    all(fixture, 'preview-after')[0].click();
    fixture.detectChanges();
  };
  const statesOf = (fixture: ComponentFixture<QuestionPreview>) => all(fixture, 'choice').map(card => card.getAttribute('data-state'));

  describe('an MCQ as it opens (CA-53)', () => {
    it('shows its type, theme, points, title and four choices, open to the votes', () => {
      const fixture = render(MCQ);

      expect(textsOf(fixture, 'type-tag')).toEqual(['MCQ']);
      expect(textsOf(fixture, 'theme-tag')).toEqual(['Géographie']);
      expect(textsOf(fixture, 'points')).toEqual(['+20']);
      expect(textsOf(fixture, 'question-title')).toEqual(['Quelle est la capitale de l\'Australie ?']);
      expect(textsOf(fixture, 'question-banner')).toEqual(['Vote en cours']);
      expect(textsOf(fixture, 'choice-letter')).toEqual(['A', 'B', 'C', 'D']);
      expect(textsOf(fixture, 'choice-text')).toEqual(['Sydney', 'Melbourne', 'Canberra', 'Perth']);
      expect(statesOf(fixture)).toEqual([null, null, null, null]);
    });

    it('invents nothing of a game: no vote, no progress in a quiz, and a full gauge that does not run', () => {
      const fixture = render(MCQ);

      expect(textsOf(fixture, 'choice-count')).toEqual(['0 vote', '0 vote', '0 vote', '0 vote']);
      expect(textsOf(fixture, 'question-progress')).toEqual([]);
      expect(textsOf(fixture, 'chrono')).toEqual(['30s']);
      expect(all(fixture, 'chrono-fill')[0].style.width).toBe('100%');
      expect(schedule).not.toHaveBeenCalled();
    });

    it('is given neither the answer of a SPEED question nor its buttons', () => {
      const fixture = render(MCQ);

      expect(all(fixture, 'answer-card')).toEqual([]);
    });
  });

  describe('the correction of an MCQ (CA-54)', () => {
    it('shows the right choice in green and the others wrong, once "Correction" is chosen', () => {
      const fixture = render(MCQ);
      expect(textsOf(fixture, 'preview-before')).toEqual(['Question']);
      expect(textsOf(fixture, 'preview-after')).toEqual(['Correction']);

      showAfter(fixture);

      expect(statesOf(fixture)).toEqual(['wrong', 'wrong', 'correct', 'wrong']);
      expect(textsOf(fixture, 'question-banner')).toEqual(['Correction']);
      expect(textsOf(fixture, 'corrected-tag')).toEqual(['Corrigée']);
      // Le temps auquel le vote se serait clos est inconnu : la jauge n'en invente pas.
      expect(textsOf(fixture, 'chrono')).toEqual(['—']);
      expect(all(fixture, 'preview-no-correct')).toEqual([]);
    });

    it('says which button is chosen, and comes back to the question', () => {
      const fixture = render(MCQ);
      const pressed = () => ['preview-before', 'preview-after'].map(testId => all(fixture, testId)[0].getAttribute('aria-pressed'));
      expect(pressed()).toEqual(['true', 'false']);

      showAfter(fixture);
      expect(pressed()).toEqual(['false', 'true']);

      all(fixture, 'preview-before')[0].click();
      fixture.detectChanges();
      expect(pressed()).toEqual(['true', 'false']);
      expect(statesOf(fixture)).toEqual([null, null, null, null]);
    });

    it('condemns no choice while no right one is checked, and says so', () => {
      const fixture = render({ ...MCQ, correctIndex: null });
      expect(all(fixture, 'preview-no-correct')).toEqual([]);

      showAfter(fixture);

      expect(statesOf(fixture)).toEqual([null, null, null, null]);
      expect(textsOf(fixture, 'preview-no-correct')).toEqual(['Cochez la bonne réponse pour voir la correction.']);
    });
  });

  describe('a SPEED question (CA-55)', () => {
    it('shows its expected answer while a buzz is awaited, with neither choices nor buttons', () => {
      const fixture = render(SPEED);

      expect(textsOf(fixture, 'type-tag')).toEqual(['SPEED']);
      // Ce que lit la feuille de style pour la bascule et le halo magenta.
      expect((fixture.nativeElement as HTMLElement).getAttribute('data-type')).toBe('SPEED');
      expect(textsOf(fixture, 'question-banner')).toEqual(['En attente du buzz']);
      expect(textsOf(fixture, 'expected-answer')).toEqual(['Léonard de Vinci']);
      expect(textsOf(fixture, 'chrono')).toEqual(['30s']);
      expect(all(fixture, 'choice')).toEqual([]);
      expect(all(fixture, 'verdict')).toEqual([]);
    });

    it('shows the judging step once "Après buzz" is chosen: no invented name, and buttons that cannot be clicked', () => {
      const fixture = render(SPEED);
      expect(textsOf(fixture, 'preview-before')).toEqual(['Avant buzz']);
      expect(textsOf(fixture, 'preview-after')).toEqual(['Après buzz']);

      showAfter(fixture);

      expect(textsOf(fixture, 'question-banner')).toEqual(['Buzz reçu']);
      expect(textsOf(fixture, 'answer-hint')).toEqual(['Le joueur répond à voix haute']);
      expect(textsOf(fixture, 'chrono-badge')).toEqual(['GELÉ AU BUZZ']);
      expect(textsOf(fixture, 'chrono')).toEqual(['—']);
      expect(['invalidate', 'validate'].map(testId => (all(fixture, testId)[0] as HTMLButtonElement).disabled)).toEqual([true, true]);
      // Aucune case à cocher en SPEED : la note des MCQ ne la concerne pas.
      expect(all(fixture, 'preview-no-correct')).toEqual([]);
    });
  });

  describe('what is not written yet (CA-56)', () => {
    it.each([
      ['empty', ''],
      ['blank', '   '],
    ])('stands in for the %s title, choices and answer, marked as pending', (_, blank) => {
      const mcq = render({ ...MCQ, theme: null, title: blank, choices: ['Sydney', blank, 'Canberra', 'Perth'] });
      expect(textsOf(mcq, 'question-title')).toEqual(['L\'énoncé s\'affichera ici']);
      expect(textsOf(mcq, 'choice-text')).toEqual(['Sydney', 'Choix 2', 'Canberra', 'Perth']);
      expect(all(mcq, 'theme-tag')).toEqual([]);
      expect(mcq.nativeElement.querySelector('app-question-line').hasAttribute('data-pending')).toBe(true);
      expect(all(mcq, 'choice').map(card => card.hasAttribute('data-pending'))).toEqual([false, true, false, false]);

      mcq.componentRef.setInput('question', { ...SPEED, answer: blank });
      mcq.detectChanges();
      expect(textsOf(mcq, 'expected-answer')).toEqual(['La réponse s\'affichera ici']);
      expect(mcq.nativeElement.querySelector('app-speed-answer').hasAttribute('data-pending')).toBe(true);
      expect(mcq.nativeElement.querySelector('app-question-line').hasAttribute('data-pending')).toBe(false);
    });

    it('cleans the title, the choices and the answer as the hub will keep them (CA-26)', () => {
      const fixture = render({ ...MCQ, title: '  Quelle   est la capitale ? ', choices: [' Sydney ', 'Melbourne', 'Canberra', 'Perth'] });
      expect(all(fixture, 'question-title')[0].textContent).toBe('Quelle est la capitale ?');
      expect(all(fixture, 'choice-text')[0].textContent).toBe('Sydney');

      fixture.componentRef.setInput('question', { ...SPEED, answer: ' Léonard de Vinci ' });
      fixture.detectChanges();
      expect(all(fixture, 'expected-answer')[0].textContent).toBe('Léonard de Vinci');
    });
  });

  describe('the media of the question (CA-57)', () => {
    it.each([
      [false, false, []],
      [true, false, ['Avec image']],
      [false, true, ['Avec son']],
      [true, true, ['Avec image', 'Avec son']],
    ])('says which ones it has (image %s, sound %s): the pilot shows neither beside the title', (hasImage, hasAudio, expected) => {
      expect(textsOf(render({ ...MCQ, hasImage, hasAudio }), 'preview-media')).toEqual(expected);
    });

    it('heads each media with its own icon', () => {
      const fixture = render({ ...MCQ, hasImage: true, hasAudio: true });

      expect(fixture.debugElement.queryAll(By.css('[data-testid="preview-media"] app-icon')).map(icon => (icon.componentInstance as IconStub).name())).toEqual(['image', 'music']);
    });
  });
});
