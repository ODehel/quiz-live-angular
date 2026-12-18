import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { RankingPanel } from './ranking-panel';

describe('RankingPanel', () => {
  let incoming: Subject<string>;
  let socketConnected: WritableSignal<boolean>;

  // Une partie démarrée de trois participants, comme le lobby la laisse : Léa (buzzer 01), Tom (02) et Max (03), tous connectés.
  const render = () => {
    incoming = new Subject<string>();
    socketConnected = signal(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        { provide: WebSocketService, useValue: { isConnected: socketConnected.asReadonly() } },
      ],
    });
    stubIconIn(RankingPanel);
    const gameState = TestBed.inject(GameStateService);
    gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }, { order: 3, name: 'Max' }] });
    gameState.applyStart({
      participants: [
        { order: 1, buzzer_username: 'quiz_buzzer_01' },
        { order: 2, buzzer_username: 'quiz_buzzer_02' },
        { order: 3, buzzer_username: 'quiz_buzzer_03' },
      ],
    });
    receive({ type: 'game_state_sync', connected_buzzers: ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03'] });
    return TestBed.createComponent(RankingPanel);
  };
  const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
  const element = (fixture: ComponentFixture<RankingPanel>) => fixture.nativeElement as HTMLElement;
  const textsOf = (fixture: ComponentFixture<RankingPanel>, testId: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());

  describe('the panel (CA-83)', () => {
    it('is titled « Classement » and says when the scores change, in every state (decision #312 C)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-title')).toEqual(['Classement']);
      expect(textsOf(fixture, 'ranking-foot')).toEqual(['Scores mis à jour à la correction']);
    });
  });
});
