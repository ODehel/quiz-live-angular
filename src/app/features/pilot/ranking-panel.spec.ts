import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { buzzLocked, buzzUnlocked, intermediateRanking, playerAnswered, questionChoices, questionOpen, questionResultSummary, questionTitle, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
import { IconStub } from '../../shared/ui/icon/icon.stub';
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
    // Le hub ne décrit aucune partie avant qu'elle existe : la liste des buzzers vient d'un sync partiel, reçu avant.
    receive({ type: 'game_state_sync', connected_buzzers: ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03'] });
    gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }, { order: 3, name: 'Max' }] });
    gameState.applyStart({
      participants: [
        { order: 1, buzzer_username: 'quiz_buzzer_01' },
        { order: 2, buzzer_username: 'quiz_buzzer_02' },
        { order: 3, buzzer_username: 'quiz_buzzer_03' },
      ],
    });
    return TestBed.createComponent(RankingPanel);
  };
  const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
  const element = (fixture: ComponentFixture<RankingPanel>) => fixture.nativeElement as HTMLElement;
  const textsOf = (fixture: ComponentFixture<RankingPanel>, testId: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());
  const rows = (fixture: ComponentFixture<RankingPanel>) => Array.from(element(fixture).querySelectorAll<HTMLElement>('[data-testid="ranking-row"]'));
  const attributesOf = (fixture: ComponentFixture<RankingPanel>, testId: string, name: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.getAttribute(name));

  describe('the panel (CA-83)', () => {
    it('is titled « Classement » and says when the scores change, in every state (decision #312 C)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-title')).toEqual(['Classement']);
      expect(textsOf(fixture, 'ranking-foot')).toEqual(['Scores mis à jour à la correction']);
    });
  });

  describe('before the first correction (CA-84)', () => {
    it('lists the participants in their order, without rank, at 0 point, without move', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-name')).toEqual(['Léa', 'Tom', 'Max']);
      expect(textsOf(fixture, 'ranking-rank')).toEqual(['—', '—', '—']);
      expect(textsOf(fixture, 'ranking-score')).toEqual(['0 pts', '0 pts', '0 pts']);
      expect(textsOf(fixture, 'ranking-move')).toEqual(['=', '=', '=']);
      expect(attributesOf(fixture, 'ranking-move', 'data-move')).toEqual(['same', 'same', 'same']);
      expect(rows(fixture).map(row => row.getAttribute('data-podium'))).toEqual([null, null, null]);
    });

    it('draws each avatar with the initial, in the color of the buzzer of the participant (CA-70)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-avatar')).toEqual(['L', 'T', 'M']);
      expect(attributesOf(fixture, 'ranking-avatar', 'data-buzzer')).toEqual(['1', '2', '3']);
    });

    it('names the participant in the tooltip of the row, without a time, unknown before a correction (decision #312 B)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(rows(fixture).map(row => row.title)).toEqual(['Léa', 'Tom', 'Max']);
    });

    it('says « avant la première question », also while the first question runs', async () => {
      const fixture = render();
      receive({ type: 'question_title', question_index: 0, question_type: 'MCQ', title: 'Q1', time_limit: 30 });

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-meta')).toEqual(['avant la première question']);
    });
  });

  // Le classement du hub après une MCQ corrigée : Tom premier, Léa deuxième, Max troisième (rangs, scores et temps cumulés du hub).
  const ranking = (ranks: [number, number, number] = [1, 2, 3]) => [
    { rank: ranks[0], participant_name: 'Tom', cumulative_score: 120, total_time_ms: 15000 },
    { rank: ranks[1], participant_name: 'Léa', cumulative_score: 10, total_time_ms: 9000 },
    { rank: ranks[2], participant_name: 'Max', cumulative_score: 0, total_time_ms: 30000 },
  ];
  const correctMcq = (ranks?: [number, number, number]) =>
    [questionTitle(), questionChoices(), questionResultSummary({ ranking: ranking(ranks) })].forEach(receive);

  describe('after a correction (CA-84)', () => {
    it('lists the ranking of the hub in its order, with the rank and the score of each line', async () => {
      const fixture = render();
      correctMcq();

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-name')).toEqual(['Tom', 'Léa', 'Max']);
      expect(textsOf(fixture, 'ranking-rank')).toEqual(['1', '2', '3']);
      expect(textsOf(fixture, 'ranking-score')).toEqual(['120 pts', '10 pts', '0 pts']);
    });

    it('colors each avatar with the buzzer of the participant of the same name (CA-70)', async () => {
      const fixture = render();
      correctMcq();

      await fixture.whenStable();

      expect(attributesOf(fixture, 'ranking-avatar', 'data-buzzer')).toEqual(['2', '1', '3']);
    });

    it('gives the total time in the tooltip of the row, after the name (CA-83)', async () => {
      const fixture = render();
      correctMcq();

      await fixture.whenStable();

      expect(rows(fixture).map(row => row.title)).toEqual(['Tom · temps cumulé 15,0 s', 'Léa · temps cumulé 9,0 s', 'Max · temps cumulé 30,0 s']);
    });

    it('says after which question the ranking was given (CA-83)', async () => {
      const fixture = render();
      correctMcq();

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-meta')).toEqual(['après la question 1']);
    });

    // Or, argent, bronze selon la valeur du rang du hub, pas la place de la ligne (lecture annoncée à Olivier) : deux premiers ex æquo sont en or.
    it.each([
      { ranks: [1, 2, 3] as [number, number, number], podium: ['1', '2', '3'] },
      { ranks: [1, 1, 3] as [number, number, number], podium: ['1', '1', '3'] },
      { ranks: [1, 2, 4] as [number, number, number], podium: ['1', '2', null] },
    ])('puts the ranks $ranks on the podium as $podium', async ({ ranks, podium }) => {
      const fixture = render();
      correctMcq(ranks);

      await fixture.whenStable();

      expect(rows(fixture).map(row => row.getAttribute('data-podium'))).toEqual(podium);
    });
  });

  // L'évolution : les places gagnées depuis le résumé précédent, sur les rangs du hub (CA-84, lecture annoncée à Olivier).
  describe('the move of each line (CA-83, CA-84)', () => {
    const secondCorrection = () =>
      [questionOpen({ question_index: 1 }), speedResultSummary({ ranking: [
        { rank: 1, participant_name: 'Léa', cumulative_score: 110, total_time_ms: 12000 },
        { rank: 2, participant_name: 'Max', cumulative_score: 100, total_time_ms: 33000 },
        { rank: 3, participant_name: 'Tom', cumulative_score: 120, total_time_ms: 35000 },
      ] })].forEach(receive);

    it('shows the places won « ▲k » and lost « ▼k » since the previous correction', async () => {
      const fixture = render();
      correctMcq();
      secondCorrection();

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-move')).toEqual(['▲1', '▲1', '▼2']);
      expect(attributesOf(fixture, 'ranking-move', 'data-move')).toEqual(['up', 'up', 'down']);
    });

    it('keeps the moves of the corrections when the hub broadcasts an intermediate ranking (decision #312 D)', async () => {
      const fixture = render();
      correctMcq();
      secondCorrection();

      receive(intermediateRanking({ ranking: [
        { rank: 1, participant_name: 'Léa', participant_order: 1, cumulative_score: 110, total_time_ms: 12000 },
        { rank: 2, participant_name: 'Max', participant_order: 3, cumulative_score: 100, total_time_ms: 33000 },
        { rank: 3, participant_name: 'Tom', participant_order: 2, cumulative_score: 120, total_time_ms: 35000 },
      ] }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-move')).toEqual(['▲1', '▲1', '▼2']);
    });
  });

  // En `QUESTION_CLOSED`, chaque gagnant a sa ligne en vert et « +P » devant son score (CA-84).
  describe('the winners of the question just corrected (CA-84)', () => {
    const won = (fixture: ComponentFixture<RankingPanel>) => rows(fixture).map(row => row.classList.contains('won'));

    it.each([
      { type: 'MCQ', messages: [questionTitle(), questionChoices(), questionResultSummary({ ranking: ranking() })] },
      { type: 'SPEED', messages: [questionOpen(), speedResultSummary({ ranking: ranking() })] },
    ])('puts the line of the winner of the $type in green, with the points won before the score', async ({ messages }) => {
      const fixture = render();
      messages.forEach(receive);

      await fixture.whenStable();

      expect(won(fixture)).toEqual([true, false, false]);
      expect(rows(fixture).map(row => row.querySelector('[data-testid="ranking-gain"]')?.textContent?.trim() ?? null)).toEqual(['+100', null, null]);
    });

    it('shows no winner any more once the next question is asked for', async () => {
      const fixture = render();
      correctMcq();

      TestBed.inject(GameStateService).beginNextQuestion();
      await fixture.whenStable();

      expect(won(fixture)).toEqual([false, false, false]);
      expect(textsOf(fixture, 'ranking-gain')).toEqual([]);
    });
  });

  // L'icône d'état en direct de chaque ligne, dans l'ordre des lignes : son nom et son ton, `null` sans icône (CA-84, CA-80).
  const liveOf = (fixture: ComponentFixture<RankingPanel>) =>
    fixture.debugElement.queryAll(By.css('[data-testid="ranking-live"]')).map(live => {
      const icon = live.query(By.directive(IconStub));
      return icon === null ? null : `${(icon.componentInstance as IconStub).name()} ${live.nativeElement.getAttribute('data-tone')}`;
    });

  // Pendant le chrono seuls changent les icônes d'état (CA-84) ; hors question et une fois la question close, aucune (lecture annoncée à Olivier).
  describe('the live state of each line (CA-84)', () => {
    it.each([
      { moment: 'before the first question', messages: [] as Record<string, unknown>[], live: [null, null, null] },
      { moment: 'at the title of an MCQ', messages: [questionTitle()], live: ['hourglass wait', 'hourglass wait', 'hourglass wait'] },
      {
        moment: 'during the vote, once Léa has answered',
        messages: [questionTitle(), questionChoices(), playerAnswered()],
        live: ['check-circle-2 ok', 'hourglass wait', 'hourglass wait'],
      },
      { moment: 'once the MCQ is corrected', messages: [questionTitle(), questionChoices(), questionResultSummary({ ranking: ranking() })], live: [null, null, null] },
      { moment: 'while a SPEED is open', messages: [questionOpen()], live: ['circle-dot ok', 'circle-dot ok', 'circle-dot ok'] },
      { moment: 'once Tom has buzzed', messages: [questionOpen(), buzzLocked()], live: ['lock wait', 'zap buzz', 'lock wait'] },
      // Un invalidé est « bloqué » jusqu'à la fin de la question (lecture annoncée à Olivier).
      { moment: 'once Tom is invalidated', messages: [questionOpen(), buzzLocked(), buzzUnlocked()], live: ['circle-dot ok', 'lock wait', 'circle-dot ok'] },
      { moment: 'once the SPEED is closed', messages: [questionOpen(), speedResultSummary({ ranking: ranking() })], live: [null, null, null] },
    ])('is $live $moment', async ({ messages, live }) => {
      const fixture = render();
      messages.forEach(receive);

      await fixture.whenStable();

      expect(liveOf(fixture)).toEqual(live);
    });

    it('highlights the line of the participant who holds the question (CA-84)', async () => {
      const fixture = render();
      [questionOpen(), buzzLocked()].forEach(receive);

      await fixture.whenStable();

      expect(rows(fixture).map(row => row.classList.contains('hl'))).toEqual([false, true, false]);
    });

    // Même règle que la tuile (CA-80, CA-13b) : un buzzer déconnecté ou non assigné, dans tous les états ; rien tant que la liste est inconnue.
    it.each([
      { moment: 'between two questions', messages: [] as Record<string, unknown>[], live: [null, null, 'wifi-off off'] },
      { moment: 'during the vote', messages: [questionTitle(), questionChoices()], live: ['hourglass wait', 'hourglass wait', 'wifi-off off'] },
    ])('marks a disconnected buzzer with wifi-off $moment (CA-80)', async ({ messages, live }) => {
      const fixture = render();
      receive({ type: 'buzzer_disconnected', username: 'quiz_buzzer_03' });
      messages.forEach(receive);

      await fixture.whenStable();

      expect(liveOf(fixture)).toEqual(live);
    });

    it('marks no buzzer disconnected while the list of the buzzers is unknown (CA-80, CA-13b)', async () => {
      const fixture = render();
      receive({ type: 'buzzer_disconnected', username: 'quiz_buzzer_03' });

      socketConnected.set(false);
      await fixture.whenStable();

      expect(liveOf(fixture)).toEqual([null, null, null]);
    });
  });

  // À la réception d'`intermediate_ranking`, rien ne s'ouvre : le classement de droite est mis à jour depuis ce message et clignote (CA-85).
  describe('the ranking broadcast to the buzzers (CA-85)', () => {
    it('updates the lines from the message: order, ranks, scores, times and the buzzer the hub gives', async () => {
      const fixture = render();
      correctMcq();

      receive(intermediateRanking());
      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-name')).toEqual(['Tom', 'Léa', 'Max']);
      expect(textsOf(fixture, 'ranking-score')).toEqual(['220 pts', '90 pts', '0 pts']);
      expect(attributesOf(fixture, 'ranking-avatar', 'data-buzzer')).toEqual(['2', '1', '3']);
      expect(rows(fixture).map(row => row.title)).toEqual(['Tom · temps cumulé 18,2 s', 'Léa · temps cumulé 25,0 s', 'Max · temps cumulé 0,0 s']);
    });

    // Un nom alterné à chaque message relance l'animation de la feuille (deux `@keyframes` identiques), sans minuterie.
    it('flashes at each message, not before', async () => {
      const fixture = render();
      correctMcq();
      await fixture.whenStable();
      const flashes = [element(fixture).getAttribute('data-flash')];

      receive(intermediateRanking());
      await fixture.whenStable();
      flashes.push(element(fixture).getAttribute('data-flash'));
      receive(intermediateRanking());
      await fixture.whenStable();
      flashes.push(element(fixture).getAttribute('data-flash'));

      expect(flashes).toEqual([null, 'odd', 'even']);
    });
  });

  // Reprise d'une partie `OPEN` par « Voir » (#306, #307), aucun résumé reçu depuis : les scores du hub, du plus haut au plus bas (à égalité,
  // par ordre), sans rang ni temps, « = », jusqu'à la prochaine correction ou au prochain classement (décision #312 A).
  describe('a game resumed by « Voir » (decision #312 A)', () => {
    const resume = async (fixture: ComponentFixture<RankingPanel>, question_index: number) => {
      const resumed = TestBed.inject(GameStateService).resumeOpenGame('game-1');
      receive({
        type: 'game_state_sync',
        game_id: 'game-1',
        status: 'OPEN',
        question_index,
        quiz_id: 'quiz-1',
        participants: [
          { order: 1, name: 'Léa', cumulative_score: 10, buzzer_username: 'quiz_buzzer_01' },
          { order: 2, name: 'Tom', cumulative_score: 60, buzzer_username: 'quiz_buzzer_02' },
          { order: 3, name: 'Max', cumulative_score: 60, buzzer_username: 'quiz_buzzer_03' },
        ],
        connected_buzzers: ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03'],
      });
      await resumed;
      await fixture.whenStable();
    };

    it('lists the scores of the hub from the highest, by order on a tie, without rank, time nor move', async () => {
      const fixture = render();

      await resume(fixture, 2);

      expect(textsOf(fixture, 'ranking-name')).toEqual(['Tom', 'Max', 'Léa']);
      expect(textsOf(fixture, 'ranking-score')).toEqual(['60 pts', '60 pts', '10 pts']);
      expect(textsOf(fixture, 'ranking-rank')).toEqual(['—', '—', '—']);
      expect(textsOf(fixture, 'ranking-move')).toEqual(['=', '=', '=']);
      expect(rows(fixture).map(row => row.title)).toEqual(['Tom', 'Max', 'Léa']);
    });

    it('says « à la reprise de la partie », also while the next question runs', async () => {
      const fixture = render();
      await resume(fixture, 2);

      receive(questionTitle({ question_index: 2 }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-meta')).toEqual(['à la reprise de la partie']);
    });

    it('says « avant la première question » for a game resumed before its first question', async () => {
      const fixture = render();

      await resume(fixture, 0);

      expect(textsOf(fixture, 'ranking-meta')).toEqual(['avant la première question']);
    });

    it('takes the ranks and times of the hub at the next ranking broadcast, still without move', async () => {
      const fixture = render();
      await resume(fixture, 2);

      receive(intermediateRanking({ ranking: [
        { rank: 1, participant_name: 'Tom', participant_order: 2, cumulative_score: 60, total_time_ms: 20000 },
        { rank: 2, participant_name: 'Max', participant_order: 3, cumulative_score: 60, total_time_ms: 24000 },
        { rank: 3, participant_name: 'Léa', participant_order: 1, cumulative_score: 10, total_time_ms: 30000 },
      ] }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-rank')).toEqual(['1', '2', '3']);
      expect(textsOf(fixture, 'ranking-move')).toEqual(['=', '=', '=']);
      expect(textsOf(fixture, 'ranking-meta')).toEqual(['après la question 2']);
    });
  });
});
