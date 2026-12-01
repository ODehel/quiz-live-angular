import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { MONOTONIC_CLOCK } from '../../core/clock/monotonic-clock';
import { GameStateService } from '../../core/game-state/game-state.service';
import { questionChoices, questionTitle } from '../../core/game-state/game-state.test-helpers';
import { TIMER } from '../../core/timer/timer';
import { McqControl } from './mcq-control';

describe('McqControl', () => {
  let incoming: Subject<string>;

  // Le chrono de la question ouverte ne passe que par ces doublures : aucun vrai délai dans ces tests.
  const render = (waiting = false) => {
    incoming = new Subject<string>();
    TestBed.configureTestingModule({
      providers: [
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        { provide: MONOTONIC_CLOCK, useValue: { now: () => 0 } },
        { provide: TIMER, useValue: { schedule: () => {} } },
      ],
    });
    const fixture = TestBed.createComponent(McqControl);
    fixture.componentRef.setInput('waiting', waiting);
    return fixture;
  };
  const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
  const element = (fixture: ComponentFixture<McqControl>) => fixture.nativeElement as HTMLElement;
  const click = async (fixture: ComponentFixture<McqControl>, testId: string) => {
    element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
    await fixture.whenStable();
  };
  const isDisabled = (fixture: ComponentFixture<McqControl>, testId: string) =>
    element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.disabled;
  const textsOf = (fixture: ComponentFixture<McqControl>, testId: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());
  const textOf = (fixture: ComponentFixture<McqControl>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  describe('when the title is shown', () => {
    it('shows the title of the question and its time limit', async () => {
      const fixture = render();

      receive(questionTitle({ title: 'Capitale de la France ?', time_limit: 20 }));
      await fixture.whenStable();

      expect(textOf(fixture, 'question-title')).toBe('Capitale de la France ?');
      expect(textOf(fixture, 'time-limit')).toBe('20 s');
    });

    it('asks to show the choices at the click on "Afficher les choix"', async () => {
      const fixture = render();
      const asked = vi.fn();
      fixture.componentInstance.triggerChoices.subscribe(asked);
      receive(questionTitle());
      await fixture.whenStable();

      await click(fixture, 'show-choices');

      expect(asked).toHaveBeenCalledTimes(1);
    });

    it.each([
      [false, false],
      [true, true],
    ])('has "Afficher les choix" disabled = %s while waiting for the hub = %s (decision #139)', async (waiting, disabled) => {
      const fixture = render(waiting);
      receive(questionTitle());

      await fixture.whenStable();

      expect(isDisabled(fixture, 'show-choices')).toBe(disabled);
    });
  });

  describe('when the choices are shown', () => {
    const openQuestion = (choices: Record<string, unknown> = questionChoices()) => {
      receive(questionTitle());
      receive(choices);
    };

    it('shows the four choices, lettered A to D in the order of the question, and no more "Afficher les choix"', async () => {
      const fixture = render();

      openQuestion(questionChoices({ choices: ['Berlin', 'Paris', 'Rome', 'Madrid'] }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'choice-letter')).toEqual(['A', 'B', 'C', 'D']);
      expect(textsOf(fixture, 'choice-text')).toEqual(['Berlin', 'Paris', 'Rome', 'Madrid']);
      expect(element(fixture).querySelector('[data-testid="show-choices"]')).toBeNull();
    });

    it('starts the chrono from the time limit of the question', async () => {
      const fixture = render();

      receive(questionTitle({ time_limit: 25 }));
      receive(questionChoices({ time_limit: 25 }));
      await fixture.whenStable();

      expect(textOf(fixture, 'chrono')).toBe('25 s');
    });

    it('freezes the chrono at zero when the hub says that the time is over (CA-15)', async () => {
      const fixture = render();
      openQuestion();

      receive({ type: 'timer_end' });
      await fixture.whenStable();

      expect(textOf(fixture, 'chrono')).toBe('0 s');
    });
  });
});
