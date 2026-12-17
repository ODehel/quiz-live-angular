import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { playerAnswered, questionChoices, questionResultSummary, questionTitle } from '../../core/game-state/game-state.test-helpers';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { PilotTable } from './pilot-table';
import { TableSeat } from './table-seat';

describe('PilotTable', () => {
  let incoming: Subject<string>;
  let socketConnected: WritableSignal<boolean>;

  // Une partie démarrée de trois participants, comme le lobby la laisse : Léa (buzzer 01), Tom (02) et Max (03) ; seuls 01 et 02 sont connectés.
  const render = (connected: string[] = ['quiz_buzzer_01', 'quiz_buzzer_02']) => {
    incoming = new Subject<string>();
    socketConnected = signal(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        // Socket authentifiée par défaut ; `socketConnected.set(false)` rend une coupure (reconnexion en cours).
        { provide: WebSocketService, useValue: { isConnected: socketConnected.asReadonly() } },
      ],
    });
    stubIconIn(PilotTable);
    stubIconIn(TableSeat);
    const gameState = TestBed.inject(GameStateService);
    gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }, { order: 3, name: 'Max' }] });
    gameState.applyStart({
      participants: [
        { order: 1, buzzer_username: 'quiz_buzzer_01' },
        { order: 2, buzzer_username: 'quiz_buzzer_02' },
        { order: 3, buzzer_username: 'quiz_buzzer_03' },
      ],
    });
    // La liste des buzzers connectés, connue par un sync (CA-13b).
    receive({ type: 'game_state_sync', connected_buzzers: connected });
    return TestBed.createComponent(PilotTable);
  };
  const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
  const element = (fixture: ComponentFixture<PilotTable>) => fixture.nativeElement as HTMLElement;
  const textsOf = (fixture: ComponentFixture<PilotTable>, testId: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());
  const seats = (fixture: ComponentFixture<PilotTable>) => Array.from(element(fixture).querySelectorAll<HTMLElement>('[data-testid="seat"]'));
  const kinds = (fixture: ComponentFixture<PilotTable>) => seats(fixture).map(seat => seat.getAttribute('data-kind'));
  // La ligne d'état de chaque tuile, `null` pour une tuile qui n'en a pas.
  const statuses = (fixture: ComponentFixture<PilotTable>) =>
    seats(fixture).map(seat => seat.querySelector('[data-testid="seat-status"]')?.textContent?.trim() ?? null);

  describe('the panel (CA-77)', () => {
    it('is titled « Table · vue de dessus »', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'table-title')).toEqual(['Table · vue de dessus']);
    });

    it('shows one tile per participant, in their order: the initial in the avatar, the name, and the buzzer that gives its color (CA-70)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'seat-name')).toEqual(['Léa', 'Tom', 'Max']);
      expect(textsOf(fixture, 'seat-initial')).toEqual(['L', 'T', 'M']);
      expect(seats(fixture).map(seat => seat.getAttribute('data-buzzer'))).toEqual(['1', '2', '3']);
    });
  });

  describe('between two questions (decision 3 of the session, CA-77)', () => {
    it('shows neutral tiles without a status line, and no counter', async () => {
      const fixture = render(['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03']);

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['neutral', 'neutral', 'neutral']);
      expect(statuses(fixture)).toEqual([null, null, null]);
      expect(textsOf(fixture, 'table-meta')).toEqual([]);
    });
  });

  describe('a participant whose buzzer is not connected (CA-80, #167)', () => {
    it('keeps its place with « Déconnecté »', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['neutral', 'neutral', 'offline']);
      expect(statuses(fixture)).toEqual([null, null, 'Déconnecté']);
    });

    it('takes its normal state back when its buzzer reconnects', async () => {
      const fixture = render();
      await fixture.whenStable();

      receive({ type: 'buzzer_connected', username: 'quiz_buzzer_03' });
      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['neutral', 'neutral', 'neutral']);
    });

    it('shows « Déconnecté » for a participant to whom no buzzer was assigned (#167)', async () => {
      const fixture = render();
      TestBed.inject(GameStateService).applyStart({
        participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }, { order: 2, buzzer_username: null }, { order: 3, buzzer_username: 'quiz_buzzer_03' }],
      });
      receive({ type: 'buzzer_connected', username: 'quiz_buzzer_03' });

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['neutral', 'offline', 'neutral']);
    });
  });
  describe('the tiles of an MCQ question (CA-78)', () => {
    const ALL = ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03'];
    const badges = (fixture: ComponentFixture<PilotTable>) =>
      seats(fixture).map(seat => seat.querySelector('[data-testid="seat-badge"]')?.textContent?.trim() ?? null);

    it('shows every tile « En attente » at the title, without a counter (decision 3 of the session)', async () => {
      const fixture = render(ALL);
      receive(questionTitle());

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['waiting', 'waiting', 'waiting']);
      expect(statuses(fixture)).toEqual(['En attente', 'En attente', 'En attente']);
      expect(textsOf(fixture, 'table-meta')).toEqual([]);
    });

    it('lights the tile of a player who answered, with the time of the answer and the letter chosen, the others still waiting', async () => {
      const fixture = render(ALL);
      receive(questionTitle());
      receive(questionChoices());

      receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200 }));
      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['voted', 'waiting', 'waiting']);
      expect(statuses(fixture)).toEqual(['4,2 s', 'En attente', 'En attente']);
      expect(badges(fixture)).toEqual(['B', null, null]);
    });

    it('keeps the tile of a disconnected participant dashed during the vote (CA-80)', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['waiting', 'waiting', 'offline']);
    });

    it('counts « N / M ont voté » during the vote, M the players whose buzzer is connected (CA-13)', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());

      receive(playerAnswered({ participant_order: 2, participant_name: 'Tom' }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'table-meta')).toEqual(['1 / 2 ont voté']);
    });

    it('counts « N / — ont voté » while the list of the buzzers is unknown (CA-13b)', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());

      socketConnected.set(false);
      await fixture.whenStable();

      expect(textsOf(fixture, 'table-meta')).toEqual(['0 / — ont voté']);
    });

    describe('once corrected (the results of the hub)', () => {
      const corrected = async () => {
        const fixture = render(ALL);
        receive(questionTitle());
        receive(questionChoices());
        receive(questionResultSummary({
          correct_answer: 'C',
          results: [
            { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 10 },
            { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 5000, correct: true, points_earned: 30, cumulative_score: 120 },
            { participant_order: 3, participant_name: 'Max', answer: null, time_ms: 30000, correct: false, points_earned: 0, cumulative_score: 0 },
          ],
        }));
        await fixture.whenStable();
        return fixture;
      };

      it('shows right, wrong and no vote: « +P pts · temps », « 0 pt · temps », « Pas voté »', async () => {
        const fixture = await corrected();

        expect(kinds(fixture)).toEqual(['wrong', 'correct', 'novote']);
        expect(statuses(fixture)).toEqual(['0 pt · 4,2 s', '+30 pts · 5,0 s', 'Pas voté']);
        expect(badges(fixture)).toEqual(['B', 'C', null]);
      });

      it('counts « Y justes · F faux · K sans vote »', async () => {
        const fixture = await corrected();

        expect(textsOf(fixture, 'table-meta')).toEqual(['1 justes · 1 faux · 1 sans vote']);
      });
    });
  });
});
