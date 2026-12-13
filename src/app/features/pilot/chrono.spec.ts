import { TestBed } from '@angular/core/testing';
import { MONOTONIC_CLOCK } from '../../core/clock/monotonic-clock';
import { TIMER } from '../../core/timer/timer';
import { Chrono } from './chrono';

describe('Chrono', () => {
  let nowMs: number;
  let scheduled: { callback: () => void; delay: number }[];

  // Le temps ne passe que par l'horloge posée ici ; chaque `schedule` du `Timer` attend d'être déclenché par le test.
  const render = (seconds: number, limit = seconds) => {
    nowMs = 5000;
    scheduled = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: MONOTONIC_CLOCK, useValue: { now: () => nowMs } },
        { provide: TIMER, useValue: { schedule: (callback: () => void, delay: number) => scheduled.push({ callback, delay }) } },
      ],
    });
    const fixture = TestBed.createComponent(Chrono);
    fixture.componentRef.setInput('seconds', seconds);
    fixture.componentRef.setInput('limit', limit);
    fixture.detectChanges();
    return fixture;
  };
  const textOf = (fixture: ReturnType<typeof render>, testId = 'chrono') =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();
  // La largeur de la barre, en pourcentage du temps total (CA-54).
  const fillOf = (fixture: ReturnType<typeof render>) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="chrono-fill"]')?.style.width;
  // Le temps passe de `ms`, puis le dernier rendez-vous du `Timer` est tenu.
  const elapse = (fixture: ReturnType<typeof render>, ms: number) => {
    nowMs += ms;
    scheduled.pop()?.callback();
    fixture.detectChanges();
  };

  it('shows the whole time limit when the question opens', () => {
    expect(textOf(render(30))).toBe('30s');
  });

  describe('the gauge (CA-54)', () => {
    it('shows the time limit next to the time left, as "/ Ls"', () => {
      expect(textOf(render(14, 30), 'chrono-limit')).toBe('/ 30s');
    });

    it.each([
      [0, '100%'],
      [15_000, '50%'],
      [24_000, '20%'],
    ])('fills the bar with the time left over the time limit: %i ms after the start, %s', (ms, width) => {
      const fixture = render(30);

      elapse(fixture, ms);

      expect(fillOf(fixture)).toBe(width);
    });

    it('fills the bar from the time it is given, over the time limit, when it starts again after a buzz (CA-30)', () => {
      expect(fillOf(render(15, 30))).toBe('50%');
    });

    it('empties the bar once the hub says that the time is over (CA-15, CA-25)', () => {
      const fixture = render(30);

      fixture.componentRef.setInput('ended', true);
      fixture.detectChanges();

      expect(fillOf(fixture)).toBe('0%');
    });
  });

  it('counts down by the seconds that passed on the clock', () => {
    const fixture = render(30);

    elapse(fixture, 1000);

    expect(textOf(fixture)).toBe('29s');
  });

  it('keeps counting down: a tick is booked after each tick, a second later', () => {
    const fixture = render(30);

    elapse(fixture, 1000);
    elapse(fixture, 1000);
    elapse(fixture, 1000);

    expect(textOf(fixture)).toBe('27s');
    expect(scheduled.map(({ delay }) => delay)).toEqual([1000]);
  });

  it.each([
    [1, '30s'],
    [1500, '29s'],
    [29_999, '1s'],
  ])('shows whole seconds, rounded up: %i ms after the start, %s', (ms, shown) => {
    const fixture = render(30);

    elapse(fixture, ms);

    expect(textOf(fixture)).toBe(shown);
  });

  it('never goes under zero, and stops booking ticks once the time is over', () => {
    const fixture = render(30);

    elapse(fixture, 29_000);
    expect(scheduled).toHaveLength(1);
    elapse(fixture, 11_000);

    expect(textOf(fixture)).toBe('0s');
    expect(scheduled).toHaveLength(0);
  });

  it('shows zero as soon as the hub says that the time is over, whatever the local clock says (decision #141)', () => {
    const fixture = render(30);
    elapse(fixture, 2000);

    fixture.componentRef.setInput('ended', true);
    fixture.detectChanges();

    expect(textOf(fixture)).toBe('0s');
  });

  it('stops booking ticks once it is gone, as when the question is corrected before the time is over', () => {
    const fixture = render(30);
    elapse(fixture, 1000);

    fixture.destroy();
    scheduled.pop()?.callback();

    expect(scheduled).toHaveLength(0);
  });

  it('follows the clock, not the number of ticks, when a tick comes late (a tab in the background)', () => {
    const fixture = render(30);

    elapse(fixture, 7000);

    expect(textOf(fixture)).toBe('23s');
  });

  describe('suspended while a buzzer holds the question (CA-26)', () => {
    const setPaused = (fixture: ReturnType<typeof render>, paused: boolean) => {
      fixture.componentRef.setInput('paused', paused);
      fixture.detectChanges();
    };

    it('keeps the time it shows, and books no more ticks, however long it stays suspended', () => {
      const fixture = render(30);
      elapse(fixture, 1000);

      setPaused(fixture, true);
      nowMs += 5000;
      scheduled.pop()?.callback();
      fixture.detectChanges();

      expect(textOf(fixture)).toBe('29s');
      expect(scheduled).toHaveLength(0);
    });

    it('starts again from the seconds it is given when it is released, the hub clock winning over the local one (CA-30, decision #141)', () => {
      const fixture = render(30);
      elapse(fixture, 1000);
      setPaused(fixture, true);

      fixture.componentRef.setInput('seconds', 14);
      setPaused(fixture, false);
      expect(textOf(fixture)).toBe('14s');
      elapse(fixture, 1000);

      expect(textOf(fixture)).toBe('13s');
    });

    it('counts once, not twice, when it is released before the tick booked before the suspension is due', () => {
      const fixture = render(30);
      setPaused(fixture, true);
      setPaused(fixture, false);
      const [stale] = scheduled;

      nowMs += 1000;
      stale.callback();
      fixture.detectChanges();

      expect(textOf(fixture)).toBe('30s');
      expect(scheduled).toHaveLength(2);
    });
  });
});
