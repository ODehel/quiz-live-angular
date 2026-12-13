import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { buzzLocked, buzzUnlocked, playerAnswered, questionChoices, questionOpen, questionResultSummary, questionTitle, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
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
    expect(textsOf(fixture, 'player-score')).toEqual(['0 pts', '0 pts']);
  });

  describe('each card of the strip (CA-64)', () => {
    it('shows the initial of the player in the avatar', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'player-initial')).toEqual(['L', 'T']);
    });

    it('shows no rank before the first correction: no ranking has been received', async () => {
      const fixture = render();

      receive(questionOpen());
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-rank')).toEqual([]);
    });

    it('shows the rank of the last ranking received and the cumulative score, once a question is corrected', async () => {
      const fixture = render();
      receive(questionOpen());

      receive(speedResultSummary());
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-rank')).toEqual(['#2', '#1']);
      expect(textsOf(fixture, 'player-score')).toEqual(['10 pts', '220 pts']);
    });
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

  describe('once the question is corrected', () => {
    const closeQuestion = (summary: Record<string, unknown> = questionResultSummary()) => {
      receive(questionTitle());
      receive(questionChoices());
      receive(summary);
    };

    it('shows the answer, the time, the points earned and the cumulative score of each player', async () => {
      const fixture = render();

      closeQuestion();
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-answer')).toEqual(['B', 'C']);
      expect(textsOf(fixture, 'player-time')).toEqual(['4,2 s', '5,0 s']);
      expect(textsOf(fixture, 'player-points')).toEqual(['+0', '+100']);
      expect(textsOf(fixture, 'player-score')).toEqual(['10 pts', '120 pts']);
    });

    it('shows dashes, and no time, for a player who did not answer: the time of the hub is then the whole time limit', async () => {
      const fixture = render();

      closeQuestion(
        questionResultSummary({
          results: [
            { participant_order: 1, participant_name: 'Léa', answer: null, time_ms: 30000, correct: false, points_earned: 0, cumulative_score: 10 },
            { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 5000, correct: true, points_earned: 100, cumulative_score: 120 },
          ],
        }),
      );
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-answer')).toEqual(['—', 'C']);
      expect(textsOf(fixture, 'player-time')).toEqual(['—', '5,0 s']);
      expect(textsOf(fixture, 'player-points')).toEqual(['+0', '+100']);
    });
  });

  describe('between two questions', () => {
    it('forgets the answers of the question that is over, and keeps the scores', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());
      receive(playerAnswered({ participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 6100 }));
      receive(questionResultSummary());

      TestBed.inject(GameStateService).beginNextQuestion();
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-answer')).toEqual(['—', '—']);
      expect(textsOf(fixture, 'player-time')).toEqual(['—', '—']);
      expect(textsOf(fixture, 'player-points')).toEqual(['—', '—']);
      expect(textsOf(fixture, 'player-score')).toEqual(['10 pts', '120 pts']);
    });
  });

  describe('during a SPEED question (CA-27, CA-30)', () => {
    // Léa et Tom ont chacun un buzzer ; seul celui de Léa est connecté, sauf quand le test connecte les deux.
    const start = (...connected: string[]) => {
      TestBed.inject(GameStateService).applyStart({
        participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }, { order: 2, buzzer_username: 'quiz_buzzer_02' }],
      });
      connected.forEach(username => receive({ type: 'buzzer_connected', username }));
    };

    it.each([
      ['an MCQ question', () => { receive(questionTitle()); receive(questionChoices()); }],
      ['a SPEED question that is over', () => { receive(questionOpen()); receive(speedResultSummary()); }],
      ['the time between two questions', () => { receive(questionOpen()); receive(speedResultSummary()); TestBed.inject(GameStateService).beginNextQuestion(); }],
    ])('shows no status during %s', async (_when, play) => {
      const fixture = render();
      start('quiz_buzzer_01', 'quiz_buzzer_02');

      play();
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-status')).toEqual([]);
    });

    it.each([
      ['a SPEED question that is over', () => { receive(questionOpen()); receive(speedResultSummary()); }],
      ['the time between two questions', () => { receive(questionOpen()); receive(speedResultSummary()); TestBed.inject(GameStateService).beginNextQuestion(); }],
    ])('shows no status, not even a dash for a buzzer that is not connected, during %s (CA-64)', async (_when, play) => {
      const fixture = render();
      start('quiz_buzzer_01');

      play();
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-status')).toEqual([]);
    });

    it('shows "Prêt" for each player whose buzzer is connected, and a dash for the others, while nobody has buzzed', async () => {
      const fixture = render();
      start('quiz_buzzer_01');

      receive(questionOpen());
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-status')).toEqual(['Prêt', '—']);
    });

    it('leaves the buzzer out of the strip, the spotlight shows him, and marks the other players "Bloqué" while he holds the question (CA-27, CA-65)', async () => {
      const fixture = render();
      start('quiz_buzzer_01', 'quiz_buzzer_02');
      receive(questionOpen());

      receive(buzzLocked({ participant_order: 2, participant_name: 'Tom' }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-name')).toEqual(['Léa']);
      expect(textsOf(fixture, 'player-status')).toEqual(['Bloqué']);
    });

    it('lists the winner again once the question is closed: only a buzzer holding the question leaves the strip (CA-65)', async () => {
      const fixture = render();
      start('quiz_buzzer_01', 'quiz_buzzer_02');
      receive(questionOpen());
      receive(buzzLocked({ participant_order: 2, participant_name: 'Tom' }));

      receive(speedResultSummary());
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-name')).toEqual(['Léa', 'Tom']);
    });

    it('keeps the invalidated player "Bloqué" and puts the others back to "Prêt" when the question opens again (CA-30)', async () => {
      const fixture = render();
      start('quiz_buzzer_01', 'quiz_buzzer_02');
      receive(questionOpen());
      receive(buzzLocked({ participant_order: 2, participant_name: 'Tom' }));

      receive(buzzUnlocked());
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-status')).toEqual(['Prêt', 'Bloqué']);
    });
  });

  describe('the header of the strip (CA-65)', () => {
    // Léa et Tom ont chacun un buzzer, connecté.
    const start = () => {
      TestBed.inject(GameStateService).applyStart({
        participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }, { order: 2, buzzer_username: 'quiz_buzzer_02' }],
      });
      ['quiz_buzzer_01', 'quiz_buzzer_02'].forEach(username => receive({ type: 'buzzer_connected', username }));
    };
    const header = (fixture: ComponentFixture<PlayerList>) => ({
      title: textsOf(fixture, 'players-title')[0],
      counter: textsOf(fixture, 'players-counter')[0]?.replace(/\s+/g, ' '),
      variant: (fixture.nativeElement as HTMLElement).getAttribute('data-variant'),
    });

    it.each([
      { moment: 'a SPEED question open to every buzzer', play: () => receive(questionOpen()), title: 'Joueurs prêts à buzzer', counter: '2 / 2 armés', variant: 'ready' },
      { moment: 'a SPEED question open again after Tom is invalidated', play: () => { receive(questionOpen()); receive(buzzLocked()); receive(buzzUnlocked()); }, title: 'Joueurs prêts à buzzer', counter: '1 / 2 armés', variant: 'ready' },
      { moment: 'a buzz of Tom', play: () => { receive(questionOpen()); receive(buzzLocked()); }, title: 'Joueurs verrouillés', counter: '1 / 1 dans l\'attente', variant: 'locked' },
      {
        moment: 'a buzz of Léa once Tom is invalidated',
        play: () => { receive(questionOpen()); receive(buzzLocked()); receive(buzzUnlocked()); receive(buzzLocked({ buzzer_username: 'quiz_buzzer_01', participant_order: 1, participant_name: 'Léa' })); },
        title: 'Joueurs verrouillés',
        counter: '0 / 1 dans l\'attente',
        variant: 'locked',
      },
      { moment: 'a closed SPEED question', play: () => { receive(questionOpen()); receive(speedResultSummary()); }, title: 'Joueurs', counter: undefined, variant: 'compact' },
      { moment: 'the time before the first question', play: () => {}, title: 'Joueurs', counter: undefined, variant: 'compact' },
    ])('says "$title", with "$counter", in $variant cards, during $moment', async ({ play, title, counter, variant }) => {
      const fixture = render();
      start();

      play();
      await fixture.whenStable();

      expect(header(fixture)).toEqual({ title, counter, variant });
    });
  });
});
