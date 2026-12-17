import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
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
});
