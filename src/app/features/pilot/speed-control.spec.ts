import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { buzzLocked, buzzUnlocked, questionOpen, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { QuestionLine } from './question-line';
import { SpeedControl } from './speed-control';

describe('SpeedControl', () => {
  let incoming: Subject<string>;
  let connected: WritableSignal<boolean>;

  const render = (inputs: { waiting?: boolean; expectedAnswer?: string | null } = {}) => {
    incoming = new Subject<string>();
    connected = signal(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        // Socket authentifiée par défaut ; `connected.set(false)` rend une coupure (reconnexion en cours).
        { provide: WebSocketService, useValue: { isConnected: connected.asReadonly() } },
      ],
    });
    stubIconIn(SpeedControl);
    stubIconIn(QuestionLine);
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
  const isAbsent = (fixture: ComponentFixture<SpeedControl>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`) === null;

  describe('when the question opens (CA-23, CA-24, CA-66)', () => {
    it('shows the title at once, with no title step before, and leaves the time to the gauge of the play page (CA-54)', async () => {
      const fixture = render();

      receive(questionOpen({ title: 'Plus grand océan ?', time_limit: 20 }));
      await fixture.whenStable();

      expect(textOf(fixture, 'question-title')).toBe('Plus grand océan ?');
      expect(textOf(fixture, 'chrono')).toBeUndefined();
    });

    it('offers neither "Valider" nor "Invalider": there is nothing to judge before a buzz', async () => {
      const fixture = render();

      receive(questionOpen());
      await fixture.whenStable();

      expect(isAbsent(fixture, 'validate')).toBe(true);
      expect(isAbsent(fixture, 'invalidate')).toBe(true);
    });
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
  });

  describe('the decision of the master (CA-28, CA-29)', () => {
    it('shows no hint once the time is over while a buzzer holds the question: the hub waits for the master (CA-31 withdrawn)', async () => {
      const fixture = render();
      receive(questionOpen());
      receive(buzzLocked());

      receive({ type: 'timer_end' });
      await fixture.whenStable();

      expect(isAbsent(fixture, 'spotlight-hint')).toBe(true);
      expect(textOf(fixture, 'current-buzzer')).toBeDefined();
      expect(isDisabled(fixture, 'validate')).toBe(false);
      expect(isDisabled(fixture, 'invalidate')).toBe(false);
    });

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
    it('takes the buzzer out of evidence and takes "Valider" and "Invalider" off again', async () => {
      const fixture = render();
      receive(questionOpen());
      receive(buzzLocked());
      await fixture.whenStable();

      receive(buzzUnlocked());
      await fixture.whenStable();

      expect(textOf(fixture, 'current-buzzer')).toBeUndefined();
      expect(isAbsent(fixture, 'validate')).toBe(true);
      expect(isAbsent(fixture, 'invalidate')).toBe(true);
    });
  });

  describe('when the time is over with nobody buzzing (CA-25)', () => {
    it('leaves no action to take: the hub closes the question on its own', async () => {
      const fixture = render();
      receive(questionOpen({ time_limit: 20 }));
      await fixture.whenStable();

      receive({ type: 'timer_end' });
      await fixture.whenStable();

      expect(isAbsent(fixture, 'validate')).toBe(true);
      expect(isAbsent(fixture, 'invalidate')).toBe(true);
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
      expect(textOf(fixture, 'winner-points')).toBe('+100 pts');
    });

    it('says that nobody won, and shows no points', async () => {
      const fixture = render();

      await close(fixture, speedResultSummary({ winner: null }));

      expect(textOf(fixture, 'winner')).toBe('Aucun gagnant');
      expect(textOf(fixture, 'winner-points')).toBeUndefined();
    });

    it('takes the buzzer and the decision off the screen, and keeps the title', async () => {
      const fixture = render();

      await close(fixture);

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

    it.each([
      [false, false],
      [true, true],
    ])('has "Question suivante" disabled = %s while waiting for the hub = %s (CA-21, CA-34)', async (waiting, disabled) => {
      const fixture = render({ waiting });

      await close(fixture);

      expect(isDisabled(fixture, 'next-question')).toBe(disabled);
    });

    it('offers no "Question suivante" while the question is still being played', async () => {
      const fixture = render();
      receive(questionOpen());
      receive(buzzLocked());
      await fixture.whenStable();

      expect(textOf(fixture, 'next-question')).toBeUndefined();
    });
  });

  describe('the card of the expected answer, under the line of the question (CA-76, decision #138)', () => {
    const card = (fixture: ComponentFixture<SpeedControl>) =>
      ['answer-label', 'expected-answer', 'answer-hint'].map(testId => textOf(fixture, testId)?.replace(/\s+/g, ' '));
    const iconsOf = (fixture: ComponentFixture<SpeedControl>, selector: string) =>
      fixture.debugElement.query(By.css(selector))?.queryAll(By.directive(IconStub)).map(icon => (icon.componentInstance as IconStub).name());

    it.each([
      { moment: 'the question is open', play: () => {}, hint: 'Valider / Invalider apparaissent au premier buzz' },
      { moment: 'Tom holds the question', play: () => receive(buzzLocked({ participant_order: 2, participant_name: 'Tom' })), hint: 'Tom répond à voix haute' },
      { moment: 'the question is closed', play: () => { receive(buzzLocked()); receive(speedResultSummary()); }, hint: undefined },
    ])('shows "Réponse attendue" and the answer, with the hint "$hint", when $moment', async ({ play, hint }) => {
      const fixture = render({ expectedAnswer: 'Le Pacifique' });
      receive(questionOpen());

      play();
      await fixture.whenStable();

      expect(card(fixture)).toEqual(['Réponse attendue', 'Le Pacifique', hint]);
      expect(iconsOf(fixture, '[data-testid="answer-label"]')).toEqual(['shield-check']);
    });

    it('keeps the card without the answer while it is not known (CA-66)', async () => {
      const fixture = render({ expectedAnswer: null });

      receive(questionOpen());
      await fixture.whenStable();

      expect(card(fixture)).toEqual(['Réponse attendue', undefined, 'Valider / Invalider apparaissent au premier buzz']);
    });

    it('follows the line of the question', async () => {
      const fixture = render({ expectedAnswer: 'Le Pacifique' });

      receive(questionOpen());
      await fixture.whenStable();

      const answer = element(fixture).querySelector('[data-testid="answer-card"]')!;
      expect(element(fixture).querySelector('app-question-line')!.compareDocumentPosition(answer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('puts the large buttons "Invalider" then "Valider" on the right of the card while Tom holds the question', async () => {
      const fixture = render({ expectedAnswer: 'Le Pacifique' });
      receive(questionOpen());

      receive(buzzLocked());
      await fixture.whenStable();

      const buttons = Array.from(element(fixture).querySelectorAll('[data-testid="answer-card"] + [data-testid="verdict"] button'));
      expect(buttons.map(button => [button.getAttribute('data-testid'), button.textContent?.trim()])).toEqual([['invalidate', 'Invalider'], ['validate', 'Valider']]);
      expect(iconsOf(fixture, '[data-testid="verdict"]')).toEqual(['x', 'check']);
    });

    it.each([
      { moment: 'the question is open', messages: [questionOpen()] },
      { moment: 'Tom holds the question', messages: [questionOpen(), buzzLocked()] },
      { moment: 'the question is closed', messages: [questionOpen(), buzzLocked(), speedResultSummary()] },
    ])('shows no spotlight when $moment: the buzzer is on the table (CA-71)', async ({ messages }) => {
      const fixture = render();

      messages.forEach(receive);
      await fixture.whenStable();

      expect(isAbsent(fixture, 'spotlight')).toBe(true);
    });
  });

  describe('the summary on the left of the footer (CA-69)', () => {
    const BUZZERS = ['quiz_buzzer_01', 'quiz_buzzer_02'];
    const assignBuzzers = () => {
      const gameState = TestBed.inject(GameStateService);
      gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
      gameState.applyStart({ participants: [{ order: 1, buzzer_username: BUZZERS[0] }, { order: 2, buzzer_username: BUZZERS[1] }] });
    };
    // Léa et Tom ont chacun un buzzer, connecté, et la liste des buzzers est connue (premier `game_state_sync` reçu, CA-13b).
    const start = () => {
      assignBuzzers();
      receive({ type: 'game_state_sync', connected_buzzers: BUZZERS });
    };
    const summary = (fixture: ComponentFixture<SpeedControl>) => textOf(fixture, 'footer-summary')?.replace(/\s+/g, ' ');

    it.each([
      { moment: 'the question is open to every buzzer', messages: [questionOpen()], text: '2 / 2 armés' },
      { moment: 'the question is open again after Tom is invalidated', messages: [questionOpen(), buzzLocked(), buzzUnlocked()], text: '1 / 2 armés' },
      { moment: 'Tom holds the question', messages: [questionOpen(), buzzLocked()], text: 'Tom a buzzé · En attente de validation orale par le maître de jeu' },
      { moment: 'Tom has won', messages: [questionOpen(), buzzLocked(), speedResultSummary()], text: 'Gagnant : Tom · +100 pts' },
      { moment: 'nobody has won', messages: [questionOpen(), speedResultSummary({ winner: null })], text: 'Aucun gagnant' },
    ])('says "$text" when $moment', async ({ messages, text }) => {
      const fixture = render();
      start();

      messages.forEach(receive);
      await fixture.whenStable();

      expect(summary(fixture)).toBe(text);
    });

    // L'icône `zap` du résumé est à la couleur du buzzeur pendant la décision (`speed-buzzed`, écart 6 de #275, CA-70).
    it.each([
      { moment: 'the question is open to every buzzer', messages: [questionOpen()], buzzer: null },
      { moment: 'Tom holds the question', messages: [questionOpen(), buzzLocked()], buzzer: '2' },
      { moment: 'Tom has won', messages: [questionOpen(), buzzLocked(), speedResultSummary()], buzzer: null },
    ])('carries the buzzer of the player who holds the question when $moment: $buzzer', async ({ messages, buzzer }) => {
      const fixture = render();
      start();

      messages.forEach(receive);
      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="footer-summary"]')?.getAttribute('data-buzzer')).toBe(buzzer);
    });

    // La liste des buzzers est « inconnue » (même règle que le CA-13b, CA-65) : M s'écrit « — ».
    it('says "2 / — armés" before the first sync of the buzzers', async () => {
      const fixture = render();
      assignBuzzers();
      BUZZERS.forEach(username => receive({ type: 'buzzer_connected', username }));

      receive(questionOpen());
      await fixture.whenStable();

      expect(summary(fixture)).toBe('2 / — armés');
    });

    it('says "2 / — armés" while the socket is not connected, even over a known list', async () => {
      const fixture = render();
      start();
      receive(questionOpen());
      await fixture.whenStable();

      connected.set(false);
      await fixture.whenStable();

      expect(summary(fixture)).toBe('2 / — armés');
    });
  });

  describe('the line of the question and its banner (CA-72, CA-76)', () => {
    const line = (fixture: ComponentFixture<SpeedControl>) => ({
      title: element(fixture).querySelector('app-question-line [data-testid="question-title"]')?.textContent?.trim(),
      banner: textOf(fixture, 'question-banner'),
      tone: element(fixture).querySelector('[data-testid="question-banner"]')?.getAttribute('data-tone'),
      card: element(fixture).querySelector('[data-testid="question-card"]') !== null,
    });

    it.each([
      { moment: 'the question opens', messages: [questionOpen()], banner: 'En attente du buzz', tone: 'vivid' },
      { moment: 'the question opens again after an invalidation', messages: [questionOpen(), buzzLocked(), buzzUnlocked()], banner: 'En attente d\'un buzz', tone: 'vivid' },
      { moment: 'Tom holds the question', messages: [questionOpen(), buzzLocked({ participant_order: 2, participant_name: 'Tom' })], banner: 'Buzz reçu · Tom', tone: 'vivid' },
      { moment: 'the question is closed', messages: [questionOpen(), buzzLocked(), speedResultSummary()], banner: 'Question close', tone: 'done' },
    ])('shows the title on a compact line, with "$banner" when $moment', async ({ messages, banner, tone }) => {
      const fixture = render();

      messages.forEach(receive);
      await fixture.whenStable();

      expect(line(fixture)).toEqual({ title: 'Quel est le plus grand océan ?', banner, tone, card: false });
    });
  });
});
