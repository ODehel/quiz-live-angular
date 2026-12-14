import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { buzzLocked, buzzUnlocked, questionChoices, questionOpen, questionTitle, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { PlayerList } from './player-list';

describe('PlayerList', () => {
  let incoming: Subject<string>;
  let connected: WritableSignal<boolean>;

  // Une partie démarrée de deux participants, comme le lobby la laisse.
  const render = () => {
    incoming = new Subject<string>();
    connected = signal(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        // Socket authentifiée par défaut ; `connected.set(false)` rend une coupure (reconnexion en cours).
        { provide: WebSocketService, useValue: { isConnected: connected.asReadonly() } },
      ],
    });
    stubIconIn(PlayerList);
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

  const buzzersOf = (fixture: ComponentFixture<PlayerList>) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="player-row"]')).map(card => card.getAttribute('data-buzzer'));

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

    it('carries the buzzer of the participant: the N-th participant has the N-th buzzer, and its color (CA-70)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(buzzersOf(fixture)).toEqual(['1', '2']);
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

  it('keeps the scores of the last correction between two questions', async () => {
    const fixture = render();
    receive(questionOpen());
    receive(speedResultSummary());

    TestBed.inject(GameStateService).beginNextQuestion();
    await fixture.whenStable();

    expect(textsOf(fixture, 'player-score')).toEqual(['10 pts', '220 pts']);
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

    it('keeps on each card the buzzer of its own participant, not its place in the strip, while the first one holds the question (CA-70)', async () => {
      const fixture = render();
      start('quiz_buzzer_01', 'quiz_buzzer_02');
      receive(questionOpen());

      receive(buzzLocked({ participant_order: 1, participant_name: 'Léa' }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'player-name')).toEqual(['Tom']);
      expect(buzzersOf(fixture)).toEqual(['2']);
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
    const BUZZERS = ['quiz_buzzer_01', 'quiz_buzzer_02'];
    const assignBuzzers = () => TestBed.inject(GameStateService).applyStart({
      participants: [{ order: 1, buzzer_username: BUZZERS[0] }, { order: 2, buzzer_username: BUZZERS[1] }],
    });
    // Léa et Tom ont chacun un buzzer, connecté, et la liste des buzzers est connue (premier `game_state_sync` reçu, CA-13b).
    const start = () => {
      assignBuzzers();
      receive({ type: 'game_state_sync', connected_buzzers: BUZZERS });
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

    // La liste des buzzers est « inconnue » (même règle que le CA-13b) : M s'écrit « — », N compte les cartes « Prêt » ou en attente.
    it.each([
      { moment: 'a SPEED question open', play: () => receive(questionOpen()), counter: '2 / — armés' },
      { moment: 'a buzz of Tom', play: () => { receive(questionOpen()); receive(buzzLocked()); }, counter: '1 / — dans l\'attente' },
    ])('counts "$counter" during $moment before the first sync of the buzzers', async ({ play, counter }) => {
      const fixture = render();
      assignBuzzers();
      BUZZERS.forEach(username => receive({ type: 'buzzer_connected', username }));

      play();
      await fixture.whenStable();

      expect(header(fixture).counter).toBe(counter);
    });

    it.each([
      { moment: 'a SPEED question open', play: () => receive(questionOpen()), counter: '2 / — armés' },
      { moment: 'a buzz of Tom', play: () => { receive(questionOpen()); receive(buzzLocked()); }, counter: '1 / — dans l\'attente' },
    ])('counts "$counter" during $moment while the socket is not connected, even over a known list', async ({ play, counter }) => {
      const fixture = render();
      start();
      play();
      await fixture.whenStable();

      connected.set(false);
      await fixture.whenStable();

      expect(header(fixture).counter).toBe(counter);
    });
  });
});
