import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MONOTONIC_CLOCK } from '../clock/monotonic-clock';
import { TIMER } from '../timer/timer';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { QuestionType } from '../questions/question.service';
import { Chrono } from './chrono';
import { QuestionStatus } from './question-status';

describe('Chrono', () => {
  let nowMs: number;
  let scheduled: { callback: () => void; delay: number; cancelled: boolean }[];

  // Le temps ne passe que par l'horloge posée ici ; chaque `schedule` du `Timer` attend d'être déclenché par le test.
  // Une question MCQ ouverte par défaut : le décompte tourne.
  const render = (seconds: number, limit = seconds, { status = 'QUESTION_OPEN', questionType = 'MCQ' }: { status?: QuestionStatus; questionType?: QuestionType } = {}) => {
    nowMs = 5000;
    scheduled = [];
    stubIconIn(Chrono);
    TestBed.configureTestingModule({
      providers: [
        { provide: MONOTONIC_CLOCK, useValue: { now: () => nowMs } },
        {
          provide: TIMER,
          useValue: {
            schedule: (callback: () => void, delay: number) => {
              const wait = { callback, delay, cancelled: false };
              scheduled.push(wait);
              return () => (wait.cancelled = true);
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Chrono);
    fixture.componentRef.setInput('seconds', seconds);
    fixture.componentRef.setInput('limit', limit);
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('questionType', questionType);
    fixture.detectChanges();
    return fixture;
  };
  const textOf = (fixture: ReturnType<typeof render>, testId = 'chrono') =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ').trim();
  // Les icônes dessinées dans un élément, dans l'ordre, par leur nom Lucide.
  const iconsIn = (fixture: ComponentFixture<Chrono>, selector: string) =>
    fixture.debugElement.query(By.css(selector))?.queryAll(By.directive(IconStub))
      .map(icon => ({ name: (icon.componentInstance as IconStub).name(), size: (icon.componentInstance as IconStub).size() }));
  const setStatus = (fixture: ReturnType<typeof render>, status: QuestionStatus) => {
    fixture.componentRef.setInput('status', status);
    fixture.detectChanges();
  };
  // La largeur de la barre, en pourcentage du temps total (CA-54).
  const fillOf = (fixture: ReturnType<typeof render>) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="chrono-fill"]')?.style.width;
  // Le temps passe de `ms`, puis le dernier rendez-vous du `Timer` est tenu.
  const elapse = (fixture: ReturnType<typeof render>, ms: number) => {
    nowMs += ms;
    scheduled.pop()?.callback();
    fixture.detectChanges();
  };

  const setSeconds = (fixture: ReturnType<typeof render>, seconds: number) => {
    fixture.componentRef.setInput('seconds', seconds);
    fixture.detectChanges();
  };

  describe('the waits it books are cancelled as soon as they are useless', () => {
    it('cancels the wait of the count that a new time of the hub replaces', () => {
      const fixture = render(30);
      const [first] = scheduled;

      setSeconds(fixture, 20);

      expect(first.cancelled).toBe(true);
      expect(scheduled[1].cancelled).toBe(false);
    });

    it('cancels its wait when the count is suspended', () => {
      const fixture = render(30);
      const [wait] = scheduled;

      setStatus(fixture, 'QUESTION_BUZZED');

      expect(wait.cancelled).toBe(true);
    });

    it('cancels its wait when it is gone', () => {
      const fixture = render(30);
      const [wait] = scheduled;

      fixture.destroy();

      expect(wait.cancelled).toBe(true);
    });

    it('cancels nothing that has already been held', () => {
      const fixture = render(30);
      const [held] = scheduled;
      elapse(fixture, 1000);
      const [next] = scheduled;

      fixture.destroy();

      expect(held.cancelled).toBe(false);
      expect(next.cancelled).toBe(true);
    });
  });

  describe('the tick of the hub (CA-11)', () => {
    it('shows the time of the hub as soon as it comes, whatever the local count says', () => {
      const fixture = render(30);
      elapse(fixture, 2000);

      setSeconds(fixture, 25);

      expect(textOf(fixture)).toBe('25s');
    });

    it('counts again from the time of the hub, not from the opening of the question', () => {
      const fixture = render(30);
      elapse(fixture, 2000);
      setSeconds(fixture, 25);

      elapse(fixture, 1000);

      expect(textOf(fixture)).toBe('24s');
    });

    it('does not count the time that went by before the tick twice', () => {
      const fixture = render(30);
      elapse(fixture, 4000);
      setSeconds(fixture, 25);

      elapse(fixture, 3000);

      expect(textOf(fixture)).toBe('22s');
    });

    it('shows the time of the hub, not that time minus the local count, when it comes with the buzz (a cut, decision #350)', () => {
      const fixture = render(30);
      elapse(fixture, 10_000);

      fixture.componentRef.setInput('seconds', 14);
      setStatus(fixture, 'QUESTION_BUZZED');

      expect(textOf(fixture)).toBe('14s');
    });

    it('shows the time of the hub that comes once frozen', () => {
      const fixture = render(30);
      elapse(fixture, 10_000);
      setStatus(fixture, 'QUESTION_BUZZED');

      setSeconds(fixture, 14);

      expect(textOf(fixture)).toBe('14s');
    });

    it('keeps the value it froze on at a buzz, when the time of the hub does not change', () => {
      const fixture = render(30);
      elapse(fixture, 3000);
      setStatus(fixture, 'QUESTION_BUZZED');

      expect(textOf(fixture)).toBe('27s');
    });
  });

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
    const setPaused = (fixture: ReturnType<typeof render>, paused: boolean) => setStatus(fixture, paused ? 'QUESTION_BUZZED' : 'QUESTION_OPEN');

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

  describe('while the time runs (CA-54)', () => {
    it.each([
      ['MCQ' as const, 'Temps restant pour voter'],
      ['SPEED' as const, 'Temps restant avant fin de question'],
    ])('says what the time of a %s question is for, "%s", with the icon timer, and no badge', (questionType, label) => {
      const fixture = render(30, 30, { questionType });

      expect(textOf(fixture, 'chrono-label')).toBe(label);
      expect(iconsIn(fixture, '[data-testid="chrono-label"]')).toEqual([{ name: 'timer', size: 13 }]);
      expect(textOf(fixture, 'chrono-badge')).toBeUndefined();
      expect(fixture.nativeElement.hasAttribute('data-frozen')).toBe(false);
    });

    it.each([['MCQ' as const], ['SPEED' as const]])('takes the colours of the type of the question: %s', questionType => {
      expect(render(30, 30, { questionType }).nativeElement.getAttribute('data-type')).toBe(questionType);
    });
  });

  describe('before the choices of an MCQ question (CA-55)', () => {
    it('is full, "Ls / Ls", under the label of the vote, and does not count down', () => {
      const fixture = render(30, 30, { status: 'QUESTION_TITLE' });

      nowMs += 4000;
      scheduled.pop()?.callback();
      fixture.detectChanges();

      expect([textOf(fixture), textOf(fixture, 'chrono-limit'), fillOf(fixture)]).toEqual(['30s', '/ 30s', '100%']);
      expect(textOf(fixture, 'chrono-label')).toBe('Temps restant pour voter');
      expect(scheduled).toHaveLength(0);
    });

    it('is full again for the title of the next question, even when it was not taken down in between', () => {
      const fixture = render(30);
      elapse(fixture, 4000);
      setStatus(fixture, 'QUESTION_CLOSED');

      fixture.componentRef.setInput('seconds', 25);
      fixture.componentRef.setInput('limit', 25);
      setStatus(fixture, 'QUESTION_TITLE');

      expect([textOf(fixture), fillOf(fixture)]).toEqual(['25s', '100%']);
    });

    it('starts counting down from the time limit once the choices are shown (CA-11)', () => {
      const fixture = render(30, 30, { status: 'QUESTION_TITLE' });

      setStatus(fixture, 'QUESTION_OPEN');
      elapse(fixture, 1000);

      expect(textOf(fixture)).toBe('29s');
    });
  });

  describe('frozen (CA-56)', () => {
    it('freezes on the time left at the buzz, with the icon timer-off, the label "Chrono" and the badge "GELÉ AU BUZZ"', () => {
      const fixture = render(20, 20, { questionType: 'SPEED' });
      elapse(fixture, 4000);

      setStatus(fixture, 'QUESTION_BUZZED');

      expect(textOf(fixture)).toBe('16s');
      expect(textOf(fixture, 'chrono-label')).toBe('Chrono GELÉ AU BUZZ');
      expect(iconsIn(fixture, '[data-testid="chrono-label"]')).toEqual([{ name: 'timer-off', size: 13 }, { name: 'pause', size: 10 }]);
      expect(textOf(fixture, 'chrono-badge')).toBe('GELÉ AU BUZZ');
      expect(fixture.nativeElement.getAttribute('data-frozen')).toBe('true');
    });

    it.each([
      ['MCQ' as const, 'VOTE CLÔTURÉ'],
      ['SPEED' as const, 'QUESTION CLOSE'],
    ])('freezes on the last time shown when a %s question closes, with the badge "%s" and the icon lock', (questionType, badge) => {
      const fixture = render(30, 30, { questionType });
      elapse(fixture, 12_000);

      setStatus(fixture, 'QUESTION_CLOSED');
      nowMs += 5000;
      scheduled.pop()?.callback();
      fixture.detectChanges();

      expect([textOf(fixture), fillOf(fixture)]).toEqual(['18s', '60%']);
      expect(textOf(fixture, 'chrono-label')).toBe(`Chrono ${badge}`);
      expect(iconsIn(fixture, '[data-testid="chrono-label"]')).toEqual([{ name: 'timer-off', size: 13 }, { name: 'lock', size: 10 }]);
      expect(scheduled).toHaveLength(0);
    });

    it('keeps the time left at the buzz when the question closes on the decision of the master', () => {
      const fixture = render(20, 20, { questionType: 'SPEED' });
      elapse(fixture, 4000);
      setStatus(fixture, 'QUESTION_BUZZED');

      setStatus(fixture, 'QUESTION_CLOSED');

      expect(textOf(fixture)).toBe('16s');
    });

    it('stays at zero when the question closes after the end of the time', () => {
      const fixture = render(30);
      fixture.componentRef.setInput('ended', true);
      fixture.detectChanges();

      setStatus(fixture, 'QUESTION_CLOSED');

      expect([textOf(fixture), fillOf(fixture)]).toEqual(['0s', '0%']);
    });

    it.each([['QUESTION_BUZZED' as const], ['QUESTION_CLOSED' as const]])('shows "—" and an empty bar when it never showed a time for the question: shown first in %s', status => {
      const fixture = render(30, 30, { status });

      expect([textOf(fixture), textOf(fixture, 'chrono-limit'), fillOf(fixture)]).toEqual(['—', '/ 30s', '0%']);
    });
  });
});
