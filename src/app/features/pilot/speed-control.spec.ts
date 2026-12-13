import { ComponentFixture, TestBed } from '@angular/core/testing';
import { importProvidersFrom } from '@angular/core';
import { Lock, LucideAngularModule, Pause, Timer, TimerOff } from 'lucide-angular';
import { Subject } from 'rxjs';
import { MONOTONIC_CLOCK } from '../../core/clock/monotonic-clock';
import { GameStateService } from '../../core/game-state/game-state.service';
import { buzzLocked, buzzUnlocked, questionOpen, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
import { TIMER } from '../../core/timer/timer';
import { SpeedControl } from './speed-control';

describe('SpeedControl', () => {
  let incoming: Subject<string>;
  let nowMs: number;
  let scheduled: { callback: () => void; delay: number }[];

  // Le chrono ne passe que par ces doublures : le temps ne s'écoule que quand un test le fait passer.
  const render = (inputs: { waiting?: boolean; expectedAnswer?: string | null } = {}) => {
    incoming = new Subject<string>();
    nowMs = 0;
    scheduled = [];
    TestBed.configureTestingModule({
      providers: [
        importProvidersFrom(LucideAngularModule.pick({ Lock, Pause, Timer, TimerOff })),
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        { provide: MONOTONIC_CLOCK, useValue: { now: () => nowMs } },
        { provide: TIMER, useValue: { schedule: (callback: () => void, delay: number) => scheduled.push({ callback, delay }) } },
      ],
    });
    const fixture = TestBed.createComponent(SpeedControl);
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    return fixture;
  };
  const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
  const element = (fixture: ComponentFixture<SpeedControl>) => fixture.nativeElement as HTMLElement;
  const textOf = (fixture: ComponentFixture<SpeedControl>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();
  const click = async (fixture: ComponentFixture<SpeedControl>, testId: string) => {
    element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
    await fixture.whenStable();
  };
  const isDisabled = (fixture: ComponentFixture<SpeedControl>, testId: string) =>
    element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.disabled;

  describe('when the question opens (CA-23, CA-24)', () => {
    it('shows the title and the whole time limit at once, with no title step before', async () => {
      const fixture = render();

      receive(questionOpen({ title: 'Plus grand océan ?', time_limit: 20 }));
      await fixture.whenStable();

      expect(textOf(fixture, 'question-title')).toBe('Plus grand océan ?');
      expect(textOf(fixture, 'chrono')).toBe('20s');
    });

    it('disables "Valider" and "Invalider": there is nothing to judge before a buzz', async () => {
      const fixture = render();

      receive(questionOpen());
      await fixture.whenStable();

      expect(isDisabled(fixture, 'validate')).toBe(true);
      expect(isDisabled(fixture, 'invalidate')).toBe(true);
    });
  });

  it('shows no chrono while the time limit is not known, rather than a made-up one', async () => {
    const fixture = render();

    await fixture.whenStable();

    expect(textOf(fixture, 'chrono')).toBeUndefined();
  });

  describe('when a buzzer holds the question (CA-26)', () => {
    it('puts the name of the buzzer in evidence', async () => {
      const fixture = render();
      receive(questionOpen());

      receive(buzzLocked({ participant_order: 2, participant_name: 'Tom' }));
      await fixture.whenStable();

      expect(textOf(fixture, 'current-buzzer')).toBe('Tom');
    });

    it('enables "Valider" and "Invalider"', async () => {
      const fixture = render();
      receive(questionOpen());

      receive(buzzLocked());
      await fixture.whenStable();

      expect(isDisabled(fixture, 'validate')).toBe(false);
      expect(isDisabled(fixture, 'invalidate')).toBe(false);
    });

    it('suspends the chrono, whatever the clock says', async () => {
      const fixture = render();
      receive(questionOpen({ time_limit: 20 }));
      await fixture.whenStable();
      nowMs += 1000;
      scheduled.pop()?.callback();
      await fixture.whenStable();
      expect(textOf(fixture, 'chrono')).toBe('19s');

      receive(buzzLocked());
      await fixture.whenStable();
      nowMs += 8000;
      scheduled.pop()?.callback();
      await fixture.whenStable();

      expect(textOf(fixture, 'chrono')).toBe('19s');
    });
  });

  describe('the decision of the master (CA-28, CA-29)', () => {
    it('asks to validate the answer at the click on "Valider"', async () => {
      const fixture = render();
      const asked = vi.fn();
      fixture.componentInstance.validateAnswer.subscribe(asked);
      receive(questionOpen());
      receive(buzzLocked());
      await fixture.whenStable();

      await click(fixture, 'validate');

      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('asks to invalidate the answer at the click on "Invalider"', async () => {
      const fixture = render();
      const asked = vi.fn();
      fixture.componentInstance.invalidateAnswer.subscribe(asked);
      receive(questionOpen());
      receive(buzzLocked());
      await fixture.whenStable();

      await click(fixture, 'invalidate');

      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('disables both buttons while the decision is awaited, whichever was clicked', async () => {
      const fixture = render({ waiting: true });
      receive(questionOpen());

      receive(buzzLocked());
      await fixture.whenStable();

      expect(isDisabled(fixture, 'validate')).toBe(true);
      expect(isDisabled(fixture, 'invalidate')).toBe(true);
    });
  });

  describe('when the hub opens the question again (CA-30)', () => {
    it('takes the buzzer out of evidence and disables "Valider" and "Invalider" again', async () => {
      const fixture = render();
      receive(questionOpen());
      receive(buzzLocked());
      await fixture.whenStable();

      receive(buzzUnlocked());
      await fixture.whenStable();

      expect(textOf(fixture, 'current-buzzer')).toBeUndefined();
      expect(isDisabled(fixture, 'validate')).toBe(true);
      expect(isDisabled(fixture, 'invalidate')).toBe(true);
    });

    it('starts the chrono again from the time left that the hub gives, and counts down from there', async () => {
      const fixture = render();
      receive(questionOpen({ time_limit: 20 }));
      receive(buzzLocked());
      await fixture.whenStable();

      receive(buzzUnlocked({ remaining_seconds: 14 }));
      await fixture.whenStable();
      expect(textOf(fixture, 'chrono')).toBe('14s');
      nowMs += 1000;
      scheduled.pop()?.callback();
      await fixture.whenStable();

      expect(textOf(fixture, 'chrono')).toBe('13s');
    });
  });

  describe('when the time is over with nobody buzzing (CA-25)', () => {
    it('freezes the chrono at zero and leaves no action to take: the hub closes the question on its own', async () => {
      const fixture = render();
      receive(questionOpen({ time_limit: 20 }));
      await fixture.whenStable();

      receive({ type: 'timer_end' });
      await fixture.whenStable();

      expect(textOf(fixture, 'chrono')).toBe('0s');
      expect(isDisabled(fixture, 'validate')).toBe(true);
      expect(isDisabled(fixture, 'invalidate')).toBe(true);
    });
  });

  describe('once the question is closed (CA-32)', () => {
    const close = async (fixture: ComponentFixture<SpeedControl>, summary: Record<string, unknown> = speedResultSummary()) => {
      receive(questionOpen());
      receive(buzzLocked());
      receive(summary);
      await fixture.whenStable();
    };

    it('shows the winner and the points he earned', async () => {
      const fixture = render();

      await close(fixture, speedResultSummary({ winner: { participant_order: 2, participant_name: 'Tom', time_ms: 3200, points_earned: 100, cumulative_score: 220 } }));

      expect(textOf(fixture, 'winner')).toBe('Tom');
      expect(textOf(fixture, 'winner-points')).toBe('+100 points');
    });

    it('says that nobody won, and shows no points', async () => {
      const fixture = render();

      await close(fixture, speedResultSummary({ winner: null }));

      expect(textOf(fixture, 'winner')).toBe('Aucun gagnant');
      expect(textOf(fixture, 'winner-points')).toBeUndefined();
    });

    it('takes the chrono, the buzzer and the decision off the screen, and keeps the title', async () => {
      const fixture = render();

      await close(fixture);

      expect(textOf(fixture, 'chrono')).toBeUndefined();
      expect(textOf(fixture, 'current-buzzer')).toBeUndefined();
      expect(textOf(fixture, 'validate')).toBeUndefined();
      expect(textOf(fixture, 'invalidate')).toBeUndefined();
      expect(textOf(fixture, 'question-title')).toBe('Quel est le plus grand océan ?');
    });

    it('asks for the next question at the click on "Question suivante" (CA-34)', async () => {
      const fixture = render();
      const asked = vi.fn();
      fixture.componentInstance.triggerNext.subscribe(asked);
      await close(fixture);

      await click(fixture, 'next-question');

      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('offers no "Question suivante" while the question is still being played', async () => {
      const fixture = render();
      receive(questionOpen());
      receive(buzzLocked());
      await fixture.whenStable();

      expect(textOf(fixture, 'next-question')).toBeUndefined();
    });
  });

  describe('the expected answer, which the master needs to judge a buzz (decision #138)', () => {
    it.each([
      ['open', () => {}],
      ['held by a buzzer', () => receive(buzzLocked())],
      ['closed', () => { receive(buzzLocked()); receive(speedResultSummary()); }],
    ])('is shown while the question is %s', async (_phase, play) => {
      const fixture = render({ expectedAnswer: 'Le Pacifique' });
      receive(questionOpen());

      play();
      await fixture.whenStable();

      expect(textOf(fixture, 'expected-answer')).toBe('Réponse attendue : Le Pacifique');
    });

    it('is not shown when it is not known: the screen stays whole', async () => {
      const fixture = render({ expectedAnswer: null });

      receive(questionOpen());
      await fixture.whenStable();

      expect(textOf(fixture, 'expected-answer')).toBeUndefined();
      expect(textOf(fixture, 'question-title')).toBe('Quel est le plus grand océan ?');
    });
  });
});
