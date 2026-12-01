import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { playerAnswered, questionChoices, questionTitle } from '../../core/game-state/game-state.test-helpers';
import { PlayerList } from './player-list';

describe('PlayerList', () => {
  let incoming: Subject<string>;

  // Une partie démarrée de deux participants, comme le lobby la laisse.
  const render = () => {
    incoming = new Subject<string>();
    TestBed.configureTestingModule({
      providers: [{ provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) }],
    });
    TestBed.inject(GameStateService).initFromGame({
      id: 'game-1',
      quizId: 'quiz-1',
      participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }],
    });
    return TestBed.createComponent(PlayerList);
  };
  const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
  const textsOf = (fixture: ComponentFixture<PlayerList>, testId: string) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());

  it('lists the participants with their score, in the order of the game', async () => {
    const fixture = render();

    await fixture.whenStable();

    expect(textsOf(fixture, 'player-name')).toEqual(['Léa', 'Tom']);
    expect(textsOf(fixture, 'player-score')).toEqual(['0', '0']);
  });

  describe('while the question is open', () => {
    const openQuestion = () => {
      receive(questionTitle());
      receive(questionChoices());
    };

    it('shows the answer and the time of each player who answered, matched by participant, and dashes for the others', async () => {
      const fixture = render();
      openQuestion();

      receive(playerAnswered({ participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 6100 }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-answer')).toEqual(['—', 'C']);
      expect(textsOf(fixture, 'player-time')).toEqual(['—', '6,1 s']);
    });
  });
});
