import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { playerAnswered, questionChoices, questionResultSummary, questionTitle } from '../../core/game-state/game-state.test-helpers';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { McqChoice } from './mcq-choice';
import { McqControl } from './mcq-control';
import { McqCorrectionStats } from './mcq-correction-stats';
import { McqNonVoters } from './mcq-non-voters';
import { McqPlayerPill } from './mcq-player-pill';

describe('McqControl', () => {
  let incoming: Subject<string>;
  let connected: ReturnType<typeof signal<boolean>>;

  const render = (waiting = false) => {
    incoming = new Subject<string>();
    connected = signal(true);
    stubIconIn(McqControl);
    stubIconIn(McqChoice);
    stubIconIn(McqCorrectionStats);
    stubIconIn(McqNonVoters);
    stubIconIn(McqPlayerPill);
    TestBed.configureTestingModule({
      providers: [
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        // Socket authentifiée par défaut ; `connected.set(false)` rend la coupure d'un hub qui s'arrête (reconnexion en cours).
        { provide: WebSocketService, useValue: { isConnected: connected.asReadonly() } },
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
  const statesOf = (fixture: ComponentFixture<McqControl>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="choice"]')).map(node => node.getAttribute('data-state'));
  const textOf = (fixture: ComponentFixture<McqControl>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ').trim();
  // Les icônes dessinées dans un élément, dans l'ordre, par leur nom Lucide.
  const iconsIn = (fixture: ComponentFixture<McqControl>, testId: string) =>
    fixture.debugElement.query(By.css(`[data-testid="${testId}"]`))?.queryAll(By.directive(IconStub)).map(icon => (icon.componentInstance as IconStub).name());

  // L'infobulle de chaque pastille de votant, carte par carte.
  const tooltipsOf = (fixture: ComponentFixture<McqControl>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="choice"]')).map(card =>
      Array.from(card.querySelectorAll('[data-testid="voter"]')).map(voter => voter.getAttribute('title')),
    );

  const countsOf = (fixture: ComponentFixture<McqControl>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="choice-count"]')).map(node => node.textContent?.replace(/\s+/g, ' ').trim());
  // Les pastilles de chaque carte : initiale, nom et temps de réponse de chaque votant, dans l'ordre affiché.
  const votersOf = (fixture: ComponentFixture<McqControl>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="choice"]')).map(card =>
      Array.from(card.querySelectorAll('[data-testid="voter"]')).map(voter =>
        ['voter-initial', 'voter-name', 'voter-time'].map(testId => voter.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim()),
      ),
    );

  describe('the compact line of the question (CA-61)', () => {
    it.each([
      { state: 'the title is shown', messages: [questionTitle()], banner: undefined, icons: undefined },
      { state: 'the vote is running', messages: [questionTitle(), questionChoices()], banner: 'Vote en cours', icons: [] },
      { state: 'the question is corrected', messages: [questionTitle(), questionChoices(), questionResultSummary()], banner: 'Correction', icons: ['check-circle'] },
    ])('when $state, follows the title with the banner $banner, drawn with the icons $icons', async ({ messages, banner, icons }) => {
      const fixture = render();

      messages.forEach(receive);
      await fixture.whenStable();

      expect(textOf(fixture, 'question-title')).toBe('Quelle est la capitale de la France ?');
      expect(textOf(fixture, 'question-banner')).toBe(banner);
      expect(iconsIn(fixture, 'question-banner')).toEqual(icons);
    });
  });

  describe('when the title is shown', () => {
    it('shows the title of the question, and leaves its time limit to the gauge of the play page (CA-8, CA-54)', async () => {
      const fixture = render();

      receive(questionTitle({ title: 'Capitale de la France ?', time_limit: 20 }));
      await fixture.whenStable();

      expect(textOf(fixture, 'question-title')).toBe('Capitale de la France ?');
      expect(textOf(fixture, 'time-limit')).toBeUndefined();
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

    describe('the votes on each choice, live (CA-57)', () => {

      it('counts the answers received on each choice: "vote" for 0 or 1, "votes" from 2', async () => {
        const fixture = render();
        openQuestion();

        receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'A' }));
        receive(playerAnswered({ participant_order: 2, participant_name: 'Tom', answer: 'A' }));
        receive(playerAnswered({ participant_order: 3, participant_name: 'Zoé', answer: 'B' }));
        await fixture.whenStable();

        expect(countsOf(fixture)).toEqual(['2 votes', '1 vote', '0 vote', '0 vote']);
      });

      const fillsOf = (fixture: ComponentFixture<McqControl>) =>
        Array.from(element(fixture).querySelectorAll<HTMLElement>('[data-testid="choice-fill"]')).map(node => node.style.width);

      it('fills the bar of each choice with its votes over the participants of the game', async () => {
        const fixture = render();
        TestBed.inject(GameStateService).initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }, { order: 3, name: 'Zoé' }, { order: 4, name: 'Ali' }] });
        openQuestion();

        receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'C' }));
        receive(playerAnswered({ participant_order: 2, participant_name: 'Tom', answer: 'C' }));
        receive(playerAnswered({ participant_order: 3, participant_name: 'Zoé', answer: 'A' }));
        await fixture.whenStable();

        expect(fillsOf(fixture)).toEqual(['25%', '0%', '50%', '0%']);
      });


      it('shows the voters of each choice in the order of their answers: initial, name, time of answer', async () => {
        const fixture = render();
        openQuestion();

        receive(playerAnswered({ participant_order: 2, participant_name: 'Tom', answer: 'A', time_ms: 6800 }));
        receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'A', time_ms: 4200 }));
        receive(playerAnswered({ participant_order: 3, participant_name: 'Zoé', answer: 'C', time_ms: 5100 }));
        await fixture.whenStable();

        expect(votersOf(fixture)).toEqual([[['T', 'Tom', '6,8 s'], ['L', 'Léa', '4,2 s']], [], [['Z', 'Zoé', '5,1 s']], []]);
      });

      it('carries on each voter the buzzer of the participant, and its color (CA-70)', async () => {
        const fixture = render();
        openQuestion();

        receive(playerAnswered({ participant_order: 2, participant_name: 'Tom', answer: 'A' }));
        receive(playerAnswered({ participant_order: 3, participant_name: 'Zoé', answer: 'C' }));
        await fixture.whenStable();

        expect(Array.from(element(fixture).querySelectorAll('[data-testid="voter"]')).map(pill => pill.getAttribute('data-buzzer'))).toEqual(['2', '3']);
      });

      it('names each voter and the time of the answer in the tooltip of the pill', async () => {
        const fixture = render();
        openQuestion();

        receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'A', time_ms: 4200 }));
        await fixture.whenStable();

        expect(tooltipsOf(fixture)).toEqual([['Léa · 4,2 s'], [], [], []]);
      });

      it('dims a choice nobody voted for, and says so', async () => {
        const fixture = render();
        openQuestion();

        receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'B' }));
        await fixture.whenStable();

        const cards = Array.from(element(fixture).querySelectorAll('[data-testid="choice"]'));
        expect(cards.map(card => card.hasAttribute('data-empty'))).toEqual([true, false, true, true]);
        expect(cards.map(card => card.querySelector('[data-testid="voters-empty"]')?.textContent?.trim())).toEqual([
          'Aucun joueur n\'a choisi cette réponse',
          undefined,
          'Aucun joueur n\'a choisi cette réponse',
          'Aucun joueur n\'a choisi cette réponse',
        ]);
      });

      it('leaves every bar empty when the game has no participant', async () => {
        const fixture = render();
        openQuestion();

        receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'C' }));
        await fixture.whenStable();

        expect(fillsOf(fixture)).toEqual(['0%', '0%', '0%', '0%']);
      });
    });

    describe('the progression of the vote: the answers received over the answers expected (CA-13, CA-59, decision #140)', () => {
      const startGameWithBuzzers = () => {
        const gameState = TestBed.inject(GameStateService);
        gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
        gameState.applyStart({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }, { order: 2, buzzer_username: 'quiz_buzzer_02' }] });
        receive({ type: 'game_state_sync', connected_buzzers: [] });
        receive({ type: 'buzzer_connected', username: 'quiz_buzzer_01' });
        receive({ type: 'buzzer_connected', username: 'quiz_buzzer_02' });
      };

      const fillOf = (fixture: ComponentFixture<McqControl>) => element(fixture).querySelector<HTMLElement>('[data-testid="vote-progress-fill"]')?.style.width;
      // Les initiales des joueurs attendus qui n'ont pas répondu, avec leur nom en infobulle.
      const pendingOf = (fixture: ComponentFixture<McqControl>) =>
        Array.from(element(fixture).querySelectorAll('[data-testid="pending-player"]')).map(node => [node.textContent?.trim(), node.getAttribute('title')]);

      it('fills the bar of the vote with the answers received over the answers expected', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();

        receive(playerAnswered({ participant_order: 1 }));
        await fixture.whenStable();

        expect(fillOf(fixture)).toBe('50%');
      });

      it('leaves the bar of the vote empty while the answers expected are unknown', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();
        receive(playerAnswered({ participant_order: 1 }));

        connected.set(false);
        await fixture.whenStable();

        expect(fillOf(fixture)).toBe('0%');
      });

      it('leaves the bar of the vote empty when no answer is expected', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();
        receive(playerAnswered({ participant_order: 1 }));

        receive({ type: 'buzzer_disconnected', username: 'quiz_buzzer_01' });
        receive({ type: 'buzzer_disconnected', username: 'quiz_buzzer_02' });
        await fixture.whenStable();

        expect(textOf(fixture, 'answer-count')).toBe('1 / 0 ont voté');
        expect(fillOf(fixture)).toBe('0%');
      });

      it('names the players expected who have not answered yet, by their initial', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();

        receive(playerAnswered({ participant_order: 1 }));
        await fixture.whenStable();

        expect(textOf(fixture, 'pending-label')).toBe('En attente :');
        expect(pendingOf(fixture)).toEqual([['T', 'Tom']]);
      });

      it('carries on each player expected the buzzer of the participant, and its color (CA-70)', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();

        receive(playerAnswered({ participant_order: 1 }));
        await fixture.whenStable();

        expect(Array.from(element(fixture).querySelectorAll('[data-testid="pending-player"]')).map(avatar => avatar.getAttribute('data-buzzer'))).toEqual(['2']);
      });

      it('says nothing of the waiting once every player expected has answered', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();
        await fixture.whenStable();
        expect(pendingOf(fixture)).toEqual([['L', 'Léa'], ['T', 'Tom']]);

        receive(playerAnswered({ participant_order: 2, participant_name: 'Tom' }));
        receive(playerAnswered({ participant_order: 1 }));
        await fixture.whenStable();

        expect(element(fixture).querySelector('[data-testid="pending-players"]')).toBeNull();
      });

      it('says nothing of the waiting while the answers expected are unknown', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();

        connected.set(false);
        await fixture.whenStable();

        expect(element(fixture).querySelector('[data-testid="pending-players"]')).toBeNull();
      });

      it('starts at 0 over the players connected, and counts each answer', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();
        await fixture.whenStable();
        expect(textOf(fixture, 'answer-count')).toBe('0 / 2 ont voté');

        receive(playerAnswered({ participant_order: 1 }));
        await fixture.whenStable();

        expect(textOf(fixture, 'answer-count')).toBe('1 / 2 ont voté');
      });

      it('follows the players whose buzzer disconnects and connects again', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();

        receive({ type: 'buzzer_disconnected', username: 'quiz_buzzer_02' });
        await fixture.whenStable();
        expect(textOf(fixture, 'answer-count')).toBe('0 / 1 ont voté');

        receive({ type: 'buzzer_connected', username: 'quiz_buzzer_02' });
        await fixture.whenStable();
        expect(textOf(fixture, 'answer-count')).toBe('0 / 2 ont voté');
      });

      it('shows the expected answers as unknown before the first sync of the buzzers (CA-13b)', async () => {
        const fixture = render();
        TestBed.inject(GameStateService).initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
        TestBed.inject(GameStateService).applyStart({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }, { order: 2, buzzer_username: 'quiz_buzzer_02' }] });
        openQuestion();
        receive(playerAnswered({ participant_order: 1 }));

        await fixture.whenStable();

        expect(textOf(fixture, 'answer-count')).toBe('1 / — ont voté');
      });

      it('shows the expected answers as unknown while the socket is not connected, even over a known list (CA-13b)', async () => {
        const fixture = render();
        startGameWithBuzzers();
        openQuestion();
        receive(playerAnswered({ participant_order: 1 }));
        await fixture.whenStable();
        expect(textOf(fixture, 'answer-count')).toBe('1 / 2 ont voté');

        connected.set(false);
        await fixture.whenStable();

        expect(textOf(fixture, 'answer-count')).toBe('1 / — ont voté');
      });

      it('shows the expected answers again once the socket is back, then once the first sync arrives (CA-13b)', async () => {
        const fixture = render();
        connected.set(false);
        const gameState = TestBed.inject(GameStateService);
        gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
        gameState.applyStart({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }, { order: 2, buzzer_username: 'quiz_buzzer_02' }] });
        openQuestion();
        await fixture.whenStable();
        expect(textOf(fixture, 'answer-count')).toBe('0 / — ont voté');

        connected.set(true);
        await fixture.whenStable();
        expect(textOf(fixture, 'answer-count')).toBe('0 / — ont voté');

        receive({ type: 'game_state_sync', connected_buzzers: ['quiz_buzzer_01', 'quiz_buzzer_02'] });
        await fixture.whenStable();
        expect(textOf(fixture, 'answer-count')).toBe('0 / 2 ont voté');
      });
    });

    it.each([
      ['the time is not over and the hub did not say that every player answered', true, undefined],
      ['the hub says that every player answered (CA-14)', false, { type: 'all_answered' }],
      ['the hub says that the time is over (CA-15)', false, { type: 'timer_end' }],
    ])('when %s: "Corriger" disabled = %s', async (_situation, disabled, message) => {
      const fixture = render();
      openQuestion();
      if (message !== undefined) receive(message);

      await fixture.whenStable();

      expect(isDisabled(fixture, 'correct')).toBe(disabled);
    });

    it('asks for the correction at the click on "Corriger", once it is possible (CA-16)', async () => {
      const fixture = render();
      const asked = vi.fn();
      fixture.componentInstance.triggerCorrection.subscribe(asked);
      openQuestion();
      receive({ type: 'all_answered' });
      await fixture.whenStable();

      await click(fixture, 'correct');

      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('has "Corriger" disabled again while waiting for the hub after the click, even if everything is answered (CA-16, decision #139)', async () => {
      const fixture = render(true);
      openQuestion();
      receive({ type: 'all_answered' });

      await fixture.whenStable();

      expect(isDisabled(fixture, 'correct')).toBe(true);
    });
  });

  describe('once the question is corrected', () => {
    const closeQuestion = (summary: Record<string, unknown> = questionResultSummary({ correct_answer: 'C' })) => {
      receive(questionTitle());
      receive(questionChoices());
      receive(summary);
    };

    it('highlights the correct answer and greys the others (CA-18)', async () => {
      const fixture = render();

      closeQuestion(questionResultSummary({ correct_answer: 'C' }));
      await fixture.whenStable();

      expect(statesOf(fixture)).toEqual(['wrong', 'wrong', 'correct', 'wrong']);
    });

    it('does not highlight any choice when the hub gives no correct answer', async () => {
      const fixture = render();

      closeQuestion(questionResultSummary({ correct_answer: null }));
      await fixture.whenStable();

      expect(statesOf(fixture)).toEqual(['wrong', 'wrong', 'wrong', 'wrong']);
    });

    describe('the votes on each choice, from the correction (CA-57)', () => {
      // Léa a répondu B, Zoé et Tom C (Zoé plus vite), Ali n'a pas répondu ; points de la question : 30 (bornes du hub : 1 à 50).
      const correction = () =>
        questionResultSummary({
          correct_answer: 'C',
          results: [
            { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 0 },
            { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 9000, correct: true, points_earned: 30, cumulative_score: 30 },
            { participant_order: 3, participant_name: 'Zoé', answer: 'C', time_ms: 5100, correct: true, points_earned: 30, cumulative_score: 30 },
            { participant_order: 4, participant_name: 'Ali', answer: null, time_ms: 30000, correct: false, points_earned: 0, cumulative_score: 0 },
          ],
        });

      it('counts the answers of the results on each choice, without the players who did not answer', async () => {
        const fixture = render();

        closeQuestion(correction());
        await fixture.whenStable();

        expect(countsOf(fixture)).toEqual(['0 vote', '1 vote', '2 votes', '0 vote']);
      });

      it('shows the voters of each choice from the fastest to the slowest', async () => {
        const fixture = render();

        closeQuestion(correction());
        await fixture.whenStable();

        expect(votersOf(fixture)).toEqual([[], [['L', 'Léa', '4,2 s']], [['Z', 'Zoé', '5,1 s'], ['T', 'Tom', '9,0 s']], []]);
      });
    });

    describe('the line of statistics under the choices (CA-75)', () => {
      // Sur Berlin, Paris, Rome, Madrid : Léa a répondu B (faux), Tom et Zoé C (juste, 30 points), Ali n'a pas répondu.
      const results = [
        { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 0 },
        { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 9000, correct: true, points_earned: 30, cumulative_score: 30 },
        { participant_order: 3, participant_name: 'Zoé', answer: 'C', time_ms: 5100, correct: true, points_earned: 30, cumulative_score: 30 },
        { participant_order: 4, participant_name: 'Ali', answer: null, time_ms: 30000, correct: false, points_earned: 0, cumulative_score: 0 },
      ];
      const nobodyRight = results.map(result => ({ ...result, correct: false, points_earned: 0 }));
      const choices = questionChoices({ choices: ['Berlin', 'Paris', 'Rome', 'Madrid'] });

      it.each([
        { situation: 'the points of the question are known', points: 30, correct: 'C', results, line: 'Réponse : Rome (C) · 2 / 4 justes · +60 pts distribués (2 × 30) · 50 % de réussite · 1 sans vote' },
        { situation: 'the points of the question are unknown', points: null, correct: 'C', results, line: 'Réponse : Rome (C) · 2 / 4 justes · +60 pts distribués · 50 % de réussite · 1 sans vote' },
        { situation: 'every player voted', points: 30, correct: 'C', results: results.slice(0, 3), line: 'Réponse : Rome (C) · 2 / 3 justes · +60 pts distribués (2 × 30) · 67 % de réussite' },
        { situation: 'the hub gives no correct answer', points: 30, correct: null, results: nobodyRight, line: 'Réponse : — · 0 / 4 justes · +0 pts distribués (0 × 30) · 0 % de réussite · 1 sans vote' },
        { situation: 'the hub gives no result', points: 30, correct: 'C', results: [], line: 'Réponse : Rome (C) · 0 / 0 justes · +0 pts distribués (0 × 30) · — de réussite' },
      ])('says "$line" when $situation', async ({ points, correct, results, line }) => {
        const fixture = render();
        fixture.componentRef.setInput('points', points);
        receive(questionTitle());
        receive(choices);

        receive(questionResultSummary({ correct_answer: correct, results }));
        await fixture.whenStable();

        expect(textOf(fixture, 'stats-line')).toBe(line);
        expect(iconsIn(fixture, 'stats-line')).toEqual(['check-circle-2']);
      });

      it('follows the choices', async () => {
        const fixture = render();
        receive(questionTitle());
        receive(choices);

        receive(questionResultSummary({ correct_answer: 'C', results }));
        await fixture.whenStable();

        const line = element(fixture).querySelector('[data-testid="stats-line"]')!;
        expect(element(fixture).querySelector('.choices')!.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      });

      it('is not there while the vote runs', async () => {
        const fixture = render();
        receive(questionTitle());

        receive(choices);
        await fixture.whenStable();

        expect(element(fixture).querySelector('[data-testid="stats-line"]')).toBeNull();
      });

      it('replaces the three cards of statistics and the section of the players who did not vote', async () => {
        const fixture = render();
        receive(questionTitle());
        receive(choices);

        receive(questionResultSummary({ correct_answer: 'C', results }));
        await fixture.whenStable();

        expect(element(fixture).querySelector('[data-testid="correction-stats"]')).toBeNull();
        expect(element(fixture).querySelector('[data-testid="non-voters"]')).toBeNull();
      });
    });

    describe('the statistics of the correction (CA-60)', () => {
      // Sur Berlin, Paris, Rome, Madrid : Léa a répondu B (faux), Tom et Zoé C (juste, 30 points), Ali n'a pas répondu.
      const results = [
        { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 0 },
        { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 9000, correct: true, points_earned: 30, cumulative_score: 30 },
        { participant_order: 3, participant_name: 'Zoé', answer: 'C', time_ms: 5100, correct: true, points_earned: 30, cumulative_score: 30 },
        { participant_order: 4, participant_name: 'Ali', answer: null, time_ms: 30000, correct: false, points_earned: 0, cumulative_score: 0 },
      ];
      // Chaque carte : libellé, valeur, suffixe, détail.
      const statsOf = (fixture: ComponentFixture<McqControl>) =>
        Array.from(element(fixture).querySelectorAll('[data-testid="correction-stat"]')).map(card =>
          ['stat-label', 'stat-value', 'stat-suffix', 'stat-detail'].map(testId => card.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim()),
        );

      it('shows the correct answer, the points given and the rate of success', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ correct_answer: 'C', results }));
        await fixture.whenStable();

        expect(statsOf(fixture)).toEqual([
          ['Réponse correcte', 'Rome', '(Choix C)', '2 joueurs sur 4 ont trouvé la bonne réponse'],
          ['Points distribués', '+60', 'pts', undefined],
          ['Taux de réussite', '50 %', 'de bonnes réponses', '3 ont voté · 2 ont eu juste'],
        ]);
        expect(iconsIn(fixture, 'correction-stats')).toEqual(['check-circle', 'trending-up', 'users']);
      });

      it('says "1 joueur sur T a trouvé" when a single player found the correct answer', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ correct_answer: 'C', results: results.filter(({ participant_order }) => participant_order !== 2) }));
        await fixture.whenStable();

        expect(statsOf(fixture)[0][3]).toBe('1 joueur sur 3 a trouvé la bonne réponse');
      });

      it('rounds the rate of success to the unit', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ correct_answer: 'C', results: results.slice(0, 3) }));
        await fixture.whenStable();

        expect(statsOf(fixture)[2]).toEqual(['Taux de réussite', '67 %', 'de bonnes réponses', '3 ont voté · 2 ont eu juste']);
      });

      it('shows a dash for the correct answer when the hub gives none', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ correct_answer: null, results: results.map(result => ({ ...result, correct: false, points_earned: 0 })) }));
        await fixture.whenStable();

        expect(statsOf(fixture)).toEqual([
          ['Réponse correcte', '—', undefined, '0 joueur sur 4 a trouvé la bonne réponse'],
          ['Points distribués', '+0', 'pts', undefined],
          ['Taux de réussite', '0 %', 'de bonnes réponses', '3 ont voté · 0 ont eu juste'],
        ]);
      });

      it('shows a dash for the rate of success when the hub gives no result', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ correct_answer: 'C', results: [] }));
        await fixture.whenStable();

        expect(statsOf(fixture)[2]).toEqual(['Taux de réussite', '—', 'de bonnes réponses', '0 ont voté · 0 ont eu juste']);
      });

      it('shows no statistics while the vote runs', async () => {
        const fixture = render();
        receive(questionTitle());

        receive(questionChoices());
        await fixture.whenStable();

        expect(statsOf(fixture)).toEqual([]);
      });
    });

    describe('the players who did not vote (CA-60)', () => {
      const result = (participant_order: number, participant_name: string, answer: string | null) => ({
        participant_order, participant_name, answer, time_ms: answer === null ? 30000 : 4000, correct: answer === 'C', points_earned: answer === 'C' ? 30 : 0, cumulative_score: 0,
      });
      const nonVotersOf = (fixture: ComponentFixture<McqControl>) =>
        Array.from(element(fixture).querySelectorAll('[data-testid="non-voter"]')).map(pill =>
          ['voter-initial', 'voter-name', 'non-voter-points'].map(testId => pill.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim()),
        );

      it('lists the players without an answer under the choices, with no point', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ results: [result(1, 'Léa', 'C'), result(2, 'Tom', null), result(3, 'Zoé', null)] }));
        await fixture.whenStable();

        expect(textOf(fixture, 'non-voters-label')).toBe('Non-votants');
        expect(textOf(fixture, 'non-voters-count')).toBe('2 joueurs n\'ont pas voté à temps');
        expect(nonVotersOf(fixture)).toEqual([['T', 'Tom', '0 pt'], ['Z', 'Zoé', '0 pt']]);
        expect(Array.from(element(fixture).querySelectorAll('[data-testid="non-voter"]')).map(pill => pill.getAttribute('title'))).toEqual([null, null]);
        expect(iconsIn(fixture, 'non-voters-label')).toEqual(['hourglass']);
        const choices = element(fixture).querySelector('.choices');
        expect(choices!.compareDocumentPosition(element(fixture).querySelector('[data-testid="non-voters"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      });

      it('carries on each player without an answer the buzzer of the participant, and its color (CA-70)', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ results: [result(1, 'Léa', 'C'), result(3, 'Zoé', null)] }));
        await fixture.whenStable();

        expect(Array.from(element(fixture).querySelectorAll('[data-testid="non-voter"]')).map(pill => pill.getAttribute('data-buzzer'))).toEqual(['3']);
      });

      it('says "1 joueur n\'a pas voté à temps" for a single player without an answer', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ results: [result(1, 'Léa', 'C'), result(2, 'Tom', null)] }));
        await fixture.whenStable();

        expect(textOf(fixture, 'non-voters-count')).toBe('1 joueur n\'a pas voté à temps');
      });

      it('leaves the section out when every player answered', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ results: [result(1, 'Léa', 'C'), result(2, 'Tom', 'B')] }));
        await fixture.whenStable();

        expect(element(fixture).querySelector('[data-testid="non-voters"]')).toBeNull();
      });
    });

    describe('the winners and the losers (CA-58)', () => {
      // Léa a répondu B (faux), Zoé C (juste, 30 points).
      const results = [
        { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 0 },
        { participant_order: 3, participant_name: 'Zoé', answer: 'C', time_ms: 5100, correct: true, points_earned: 30, cumulative_score: 30 },
      ];
      // Chaque votant de chaque carte : son issue, ses points et les icônes de sa pastille.
      const outcomesOf = (fixture: ComponentFixture<McqControl>) =>
        fixture.debugElement.queryAll(By.css('[data-testid="choice"]')).map(card =>
          card.queryAll(By.css('[data-testid="voter"]')).map(voter => [
            voter.attributes['data-outcome'],
            voter.query(By.css('[data-testid="voter-points"]'))?.nativeElement.textContent.trim(),
            voter.queryAll(By.directive(IconStub)).map(icon => (icon.componentInstance as IconStub).name()),
          ]),
        );
      const bannersOf = (fixture: ComponentFixture<McqControl>) =>
        Array.from(element(fixture).querySelectorAll('[data-testid="choice"]')).map(card => card.querySelector('[data-testid="correct-banner"]')?.textContent?.trim());

      it('crowns the card of the correct answer with "Réponse correcte"', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ correct_answer: 'C', results }));
        await fixture.whenStable();

        expect(bannersOf(fixture)).toEqual([undefined, undefined, 'Réponse correcte', undefined]);
        expect(iconsIn(fixture, 'correct-banner')).toEqual(['check']);
      });

      it('gives each winner the points earned, and each loser a cross', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ correct_answer: 'C', results }));
        await fixture.whenStable();

        expect(outcomesOf(fixture)).toEqual([[], [['loser', undefined, ['x']]], [['winner', '+30', []]], []]);
      });

      it('adds the points earned to the tooltip of each voter: "+P pts" for a winner, "0 pt" for a loser', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ correct_answer: 'C', results }));
        await fixture.whenStable();

        expect(tooltipsOf(fixture)).toEqual([[], ['Léa · 4,2 s · 0 pt'], ['Zoé · 5,1 s · +30 pts'], []]);
      });

      it('crowns no card and makes every voter a loser when the hub gives no correct answer', async () => {
        const fixture = render();

        closeQuestion(questionResultSummary({ correct_answer: null, results: results.map(result => ({ ...result, correct: false, points_earned: 0 })) }));
        await fixture.whenStable();

        expect(bannersOf(fixture)).toEqual([undefined, undefined, undefined, undefined]);
        expect(outcomesOf(fixture)).toEqual([[], [['loser', undefined, ['x']]], [['loser', undefined, ['x']]], []]);
      });

      it('marks no voter while the vote runs: nobody has won or lost yet', async () => {
        const fixture = render();
        receive(questionTitle());
        receive(questionChoices());

        receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'C' }));
        await fixture.whenStable();

        expect(outcomesOf(fixture)).toEqual([[], [], [[undefined, undefined, []]], []]);
        expect(bannersOf(fixture)).toEqual([undefined, undefined, undefined, undefined]);
      });
    });

    it.each([
      [false, false],
      [true, true],
    ])('has "Question suivante" disabled = %s while waiting for the hub = %s (CA-21)', async (waiting, disabled) => {
      const fixture = render(waiting);

      closeQuestion();
      await fixture.whenStable();

      expect(isDisabled(fixture, 'next-question')).toBe(disabled);
    });

    it('asks for the next question at the click on "Question suivante" (CA-21)', async () => {
      const fixture = render();
      const asked = vi.fn();
      fixture.componentInstance.triggerNext.subscribe(asked);
      closeQuestion();
      await fixture.whenStable();

      await click(fixture, 'next-question');

      expect(asked).toHaveBeenCalledTimes(1);
    });
  });

  describe('the footer of the actions (CA-61)', () => {
    const footer = (fixture: ComponentFixture<McqControl>) => element(fixture).querySelector('[data-testid="pilot-footer"]');
    const result = (participant_order: number, answer: string | null, correct: boolean, points_earned: number) => ({
      participant_order, participant_name: `Joueur ${participant_order}`, answer, time_ms: 4000, correct, points_earned, cumulative_score: points_earned,
    });

    it.each([
      { state: 'the title is shown', messages: [questionTitle()], button: 'show-choices', icons: [] },
      { state: 'the vote is running', messages: [questionTitle(), questionChoices()], button: 'correct', icons: ['lock'] },
      { state: 'the question is corrected', messages: [questionTitle(), questionChoices(), questionResultSummary()], button: 'next-question', icons: ['arrow-right'] },
    ])('holds the command of the state when $state, drawn with the icons $icons', async ({ messages, button, icons }) => {
      const fixture = render();

      messages.forEach(receive);
      await fixture.whenStable();

      expect(element(fixture).querySelector(`[data-testid="pilot-footer"] [data-testid="${button}"]`)).not.toBeNull();
      expect(iconsIn(fixture, button)).toEqual(icons);
    });

    it('says nothing on its left while the title is shown', async () => {
      const fixture = render();

      receive(questionTitle());
      await fixture.whenStable();

      expect(footer(fixture)).not.toBeNull();
      expect(element(fixture).querySelector('[data-testid="footer-summary"]')).toBeNull();
    });

    it('says how many players voted while the vote runs', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());

      receive(playerAnswered({ participant_order: 1 }));
      await fixture.whenStable();

      expect(textOf(fixture, 'footer-summary')).toBe('1 / — ont voté');
      expect(iconsIn(fixture, 'footer-summary')).toEqual(['users']);
    });

    it.each([
      { results: [result(1, 'C', true, 30), result(2, 'C', true, 30), result(3, 'B', false, 0)], summary: '2 gagnants · +60 pts distribués' },
      { results: [result(1, 'C', true, 30), result(3, 'B', false, 0)], summary: '1 gagnant · +30 pts distribués' },
      { results: [result(3, 'B', false, 0), result(4, null, false, 0)], summary: '0 gagnant · +0 pts distribués' },
    ])('says "$summary" once the question is corrected', async ({ results, summary }) => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());

      receive(questionResultSummary({ correct_answer: 'C', results }));
      await fixture.whenStable();

      expect(textOf(fixture, 'footer-summary')).toBe(summary);
      expect(iconsIn(fixture, 'footer-summary')).toEqual(['check-circle']);
    });

    it('adds "Prêt à enchaîner sur la question N" once the question is corrected, when Play gives the next question', async () => {
      const fixture = render();
      fixture.componentRef.setInput('next', 9);
      receive(questionTitle());
      receive(questionChoices());

      receive(questionResultSummary({ correct_answer: 'C', results: [result(1, 'C', true, 30)] }));
      await fixture.whenStable();

      expect(textOf(fixture, 'footer-summary')).toBe('1 gagnant · +30 pts distribués · Prêt à enchaîner sur la question 9');
    });
  });

  describe('the controls of each state', () => {
    const present = (fixture: ComponentFixture<McqControl>) =>
      ['show-choices', 'chrono', 'answer-count', 'correct', 'next-question'].filter(
        testId => element(fixture).querySelector(`[data-testid="${testId}"]`) !== null,
      );

    it.each([
      ['the title is shown', ['show-choices'], [questionTitle()]],
      // Le chrono est la jauge de `Play`, au-dessus des colonnes (CA-54).
      ['the choices are shown', ['answer-count', 'correct'], [questionTitle(), questionChoices()]],
      ['the question is corrected', ['next-question'], [questionTitle(), questionChoices(), questionResultSummary()]],
    ])('when %s, only %j is there', async (_state, expected, messages) => {
      const fixture = render();

      messages.forEach(receive);
      await fixture.whenStable();

      expect(present(fixture)).toEqual(expected);
    });
  });
});
