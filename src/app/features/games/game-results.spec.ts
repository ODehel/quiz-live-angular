import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { GameResultsData, GameService } from '../../core/games/game.service';
import { QuestionContent, QuestionService } from '../../core/questions/question.service';
import { GameStateService, GameStatus } from '../../core/game-state/game-state.service';
import { fullSync, gameAt, gameCompleted, questionOpen, questionResultSummary, questionTitle, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
import { GameResults } from './game-results';

@Component({ template: '' })
class AnotherPage {}

// Le classement du hub : Tom devant Léa devant Max, puis Zoé quatrième (rang 4, jamais sur le podium).
const ranking = [
  { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
  { rank: 2, participant_name: 'Léa', cumulative_score: 150, total_time_ms: 21000 },
  { rank: 3, participant_name: 'Max', cumulative_score: 90, total_time_ms: 25000 },
  { rank: 4, participant_name: 'Zoé', cumulative_score: 40, total_time_ms: 31500 },
];

const gameCompletedTie = [
  { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
  { rank: 1, participant_name: 'Léa', cumulative_score: 220, total_time_ms: 18200 },
  { rank: 3, participant_name: 'Max', cumulative_score: 90, total_time_ms: 25000 },
];

describe('GameResults', () => {
  let incoming: Subject<string>;

  // `played` : les messages reçus pendant la partie, avant `game_completed`.
  const render = (finalRanking: Record<string, unknown>[] = ranking, played: Record<string, unknown>[] = []) => {
    incoming = new Subject<string>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'games/new', component: AnotherPage }]),
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
      ],
    });
    TestBed.inject(GameStateService);
    played.forEach(message => incoming.next(JSON.stringify(message)));
    incoming.next(JSON.stringify(gameCompleted({ ranking: finalRanking })));
    return TestBed.createComponent(GameResults);
  };
  const element = (fixture: ComponentFixture<GameResults>) => fixture.nativeElement as HTMLElement;
  const textsOf = (fixture: ComponentFixture<GameResults>, testId: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());

  describe('the headings (texts of decision #174)', () => {
    it('names the screen and the list of every participant', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'page-title')).toEqual(['Résultats finaux']);
      expect(textsOf(fixture, 'ranking-title')).toEqual(['Classement complet']);
    });
  });

  describe('the podium (CA-44)', () => {
    it('shows the participants of rank 3 or better with rank, name, final score and total time', async () => {
      const fixture = render(ranking.slice(0, 3));

      await fixture.whenStable();

      expect(textsOf(fixture, 'podium-rank')).toEqual(['1', '2', '3']);
      expect(textsOf(fixture, 'podium-name')).toEqual(['Tom', 'Léa', 'Max']);
      expect(textsOf(fixture, 'podium-score')).toEqual(['220 pts', '150 pts', '90 pts']);
      expect(textsOf(fixture, 'podium-time')).toEqual(['18,2 s', '21,0 s', '25,0 s']);
    });

    it('gives the gold, silver and bronze medals to the ranks 1, 2 and 3', async () => {
      const fixture = render();

      await fixture.whenStable();

      const entries = Array.from(element(fixture).querySelectorAll('[data-testid="podium-entry"]'));
      expect(entries.map(entry => entry.getAttribute('data-medal'))).toEqual(['gold', 'silver', 'bronze']);
      expect(textsOf(fixture, 'podium-medal')).toEqual(['Or', 'Argent', 'Bronze']);
    });

    it('gives two gold medals and no silver one to a tie for the first place: the medal follows the rank, not the line (decision #144)', async () => {
      const fixture = render([
        { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
        { rank: 1, participant_name: 'Léa', cumulative_score: 220, total_time_ms: 18200 },
        { rank: 3, participant_name: 'Max', cumulative_score: 90, total_time_ms: 25000 },
        { rank: 4, participant_name: 'Zoé', cumulative_score: 40, total_time_ms: 31500 },
      ]);

      await fixture.whenStable();

      expect(textsOf(fixture, 'podium-name')).toEqual(['Tom', 'Léa', 'Max']);
      expect(textsOf(fixture, 'podium-rank')).toEqual(['1', '1', '3']);
      const entries = Array.from(element(fixture).querySelectorAll('[data-testid="podium-entry"]'));
      expect(entries.map(entry => entry.getAttribute('data-medal'))).toEqual(['gold', 'gold', 'bronze']);
    });

    it('shows more than three lines when several participants share the second place', async () => {
      const fixture = render([
        { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
        { rank: 2, participant_name: 'Léa', cumulative_score: 150, total_time_ms: 21000 },
        { rank: 2, participant_name: 'Max', cumulative_score: 150, total_time_ms: 21000 },
        { rank: 2, participant_name: 'Zoé', cumulative_score: 150, total_time_ms: 21000 },
        { rank: 5, participant_name: 'Sam', cumulative_score: 10, total_time_ms: 40000 },
      ]);

      await fixture.whenStable();

      expect(textsOf(fixture, 'podium-name')).toEqual(['Tom', 'Léa', 'Max', 'Zoé']);
    });

    it('leaves the participants of a rank beyond 3 off the podium', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'podium-name')).toEqual(['Tom', 'Léa', 'Max']);
    });
  });

  describe('the full ranking (decision #136)', () => {
    it('lists every participant of game_completed, the podium ones included, with rank, name, final score and total time', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-rank')).toEqual(['1', '2', '3', '4']);
      expect(textsOf(fixture, 'ranking-name')).toEqual(['Tom', 'Léa', 'Max', 'Zoé']);
      expect(textsOf(fixture, 'ranking-score')).toEqual(['220 pts', '150 pts', '90 pts', '40 pts']);
      expect(textsOf(fixture, 'ranking-time')).toEqual(['18,2 s', '21,0 s', '25,0 s', '31,5 s']);
    });
  });

  describe('the full ranking, beyond the cases above', () => {
    it('shows the ranks of the hub as they are: tied participants share a rank and the next one skips it (1, 1, 3)', async () => {
      const fixture = render(gameCompletedTie);

      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-rank')).toEqual(['1', '1', '3']);
    });

    it('shows no line, and still the new game button, when the game is COMPLETED with no ranking known', async () => {
      const fixture = render();
      const gameState = TestBed.inject(GameStateService);
      gameState.reset();
      // Un sync `COMPLETED` sans classement est rejeté (décision #191) : la garde du composant ne se prouve que par une écriture directe.
      gameState.state.update(state => ({ ...state, status: 'COMPLETED' }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'ranking-name')).toEqual([]);
      expect(textsOf(fixture, 'podium-name')).toEqual([]);
      expect(element(fixture).querySelector('[data-testid="new-game"]')).not.toBeNull();
    });
  });

  describe('the new game button (CA-47)', () => {
    const button = (fixture: ComponentFixture<GameResults>) =>
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="new-game"]');

    it('leads to the game creation page', async () => {
      const fixture = render();
      await fixture.whenStable();

      expect(button(fixture)?.textContent?.trim()).toBe('Nouvelle partie');
      button(fixture)?.click();
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/games/new');
    });

    it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_CLOSED'])('is not offered while another game is %s: the hub allows one active game at a time', async status => {
      const fixture = render();
      gameAt(TestBed.inject(GameStateService), message => incoming.next(JSON.stringify(message)), status);
      await fixture.whenStable();

      expect(button(fixture)).toBeNull();
    });
  });

  // Le hub ne garantit pas des noms uniques : deux homonymes ne doivent pas donner deux fois la même clé de suivi (NG0955).
  describe('two participants of the same name', () => {
    const homonyms = [
      { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
      { rank: 2, participant_name: 'Tom', cumulative_score: 150, total_time_ms: 21000 },
      { rank: 3, participant_name: 'Léa', cumulative_score: 90, total_time_ms: 25000 },
    ];

    it('are listed on the podium, in the full ranking and as columns of the detail, without a duplicated tracking key', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const fixture = render(ranking, [questionTitle({ question_index: 0, title: 'Capitale de la France ?' }), questionResultSummary()]);
      await fixture.whenStable();
      // Angular ne contrôle les clés dupliquées que lorsqu'une liste déjà affichée change : on remplace le classement.
      incoming.next(JSON.stringify(gameCompleted({ ranking: homonyms })));
      await fixture.whenStable();

      expect(textsOf(fixture, 'podium-name')).toEqual(['Tom', 'Tom', 'Léa']);
      expect(textsOf(fixture, 'ranking-name')).toEqual(['Tom', 'Tom', 'Léa']);
      expect(textsOf(fixture, 'detail-column')).toEqual(['Tom', 'Tom', 'Léa']);
      expect([...warn.mock.calls, ...error.mock.calls].flat().join(' ')).not.toContain('NG0955');
      warn.mockRestore();
      error.mockRestore();
    });
  });

  describe('the per-question detail: the rows (CA-45)', () => {
    const mcq = (index: number, title: string) => [questionTitle({ question_index: index, title }), questionResultSummary()];
    const speed = (index: number, title: string) => [questionOpen({ question_index: index, title }), speedResultSummary()];

    it('shows a row per played question, in the order of the questions: number from 1, title and type pill', async () => {
      const fixture = render(ranking, [...mcq(0, 'Capitale de la France ?'), ...speed(1, 'Plus grand océan ?')]);

      await fixture.whenStable();

      expect(textsOf(fixture, 'detail-row-number')).toEqual(['Q1', 'Q2']);
      expect(textsOf(fixture, 'detail-row-title')).toEqual(['Capitale de la France ?', 'Plus grand océan ?']);
      expect(textsOf(fixture, 'detail-row-type')).toEqual(['MCQ', 'SPEED']);
    });

    it('shows a column per participant, in the order of the final ranking', async () => {
      const fixture = render(ranking, mcq(0, 'Capitale de la France ?'));

      await fixture.whenStable();

      expect(textsOf(fixture, 'detail-column')).toEqual(['Tom', 'Léa', 'Max', 'Zoé']);
    });
  });

  describe('the per-question detail: the MCQ cells (CA-45)', () => {
    const result = (name: string, changes: Record<string, unknown>) =>
      ({ participant_order: 1, participant_name: name, answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 0, ...changes });
    const cellsOf = (fixture: ComponentFixture<GameResults>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="detail-cell"]')).map(cell => [cell.getAttribute('data-tone'), cell.textContent?.trim()]);

    it('colors a correct answer green with its points, a wrong one red with 0, and no answer grey with a dash', async () => {
      const results = [
        result('Tom', { correct: true, points_earned: 100 }),
        result('Léa', { correct: false, points_earned: 0 }),
        result('Max', { answer: null }),
      ];
      const fixture = render(ranking.slice(0, 3), [questionTitle(), questionResultSummary({ results })]);

      await fixture.whenStable();

      expect(cellsOf(fixture)).toEqual([['success', '+100'], ['danger', '0'], ['neutral', '–']]);
    });

    it('shows a grey dash for a participant missing from the results of the question', async () => {
      const fixture = render(ranking.slice(0, 3), [questionTitle(), questionResultSummary({ results: [result('Tom', { correct: true, points_earned: 100 })] })]);

      await fixture.whenStable();

      expect(cellsOf(fixture)).toEqual([['success', '+100'], ['neutral', '–'], ['neutral', '–']]);
    });
  });

  describe('the per-question detail: the SPEED cells (CA-45, CA-46)', () => {
    const cellsOf = (fixture: ComponentFixture<GameResults>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="detail-cell"]')).map(cell => [cell.getAttribute('data-tone'), cell.textContent?.trim()]);

    it('colors the winner green with the points won and every other participant grey with 0, whatever the buzzers say', async () => {
      const fixture = render(ranking.slice(0, 3), [questionOpen(), speedResultSummary()]);

      await fixture.whenStable();

      expect(cellsOf(fixture)).toEqual([['success', '+100'], ['neutral', '0'], ['neutral', '0']]);
    });

    it('shows 0, not +0, for a winner who earned no point', async () => {
      const winner = { participant_order: 2, participant_name: 'Tom', time_ms: 3200, points_earned: 0, cumulative_score: 220 };
      const fixture = render(ranking.slice(0, 3), [questionOpen(), speedResultSummary({ winner })]);

      await fixture.whenStable();

      expect(cellsOf(fixture)[0]).toEqual(['success', '0']);
    });

    it('shows a grey dash for every participant when nobody won the question', async () => {
      const fixture = render(ranking.slice(0, 3), [questionOpen(), speedResultSummary({ winner: null })]);

      await fixture.whenStable();

      expect(cellsOf(fixture)).toEqual([['neutral', '–'], ['neutral', '–'], ['neutral', '–']]);
    });
  });

  describe('the per-question detail: the section (CA-45)', () => {
    const section = (fixture: ComponentFixture<GameResults>) => element(fixture).querySelector('[data-testid="detail-section"]');

    it('is titled "Détail par question" under the full ranking when a question was played', async () => {
      const fixture = render(ranking, [questionTitle(), questionResultSummary()]);

      await fixture.whenStable();

      expect(textsOf(fixture, 'detail-title')).toEqual(['Détail par question']);
      expect(section(fixture)).not.toBeNull();
    });

    it('is hidden, title and text included, when no question was recorded (page reloaded or opened by a COMPLETED sync)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(section(fixture)).toBeNull();
      expect(element(fixture).textContent).not.toContain('Détail par question');
    });
  });

  describe('the per-question detail: the table (CA-45, accessibility)', () => {
    it('is a table named by its title, with a header per column, a header per row and as many cells per row as there are columns', async () => {
      const fixture = render(ranking, [questionTitle(), questionResultSummary(), questionOpen({ question_index: 1 }), speedResultSummary()]);

      await fixture.whenStable();

      const table = element(fixture).querySelector('table');
      const title = element(fixture).querySelector('[data-testid="detail-title"]');
      expect(title?.id).not.toBe('');
      expect(table?.getAttribute('aria-labelledby')).toBe(title?.id);
      const columns = Array.from(table?.querySelectorAll('thead th') ?? []);
      expect(columns.map(column => column.getAttribute('scope'))).toEqual(['col', 'col', 'col', 'col', 'col']);
      expect(columns.map(column => column.textContent?.trim())).toEqual(['Question', 'Tom', 'Léa', 'Max', 'Zoé']);
      const rows = Array.from(table?.querySelectorAll('tbody tr') ?? []);
      expect(rows.map(row => row.querySelectorAll('th[scope="row"]').length)).toEqual([1, 1]);
      expect(rows.map(row => row.children.length)).toEqual([5, 5]);
    });

    it('can be scrolled sideways by keyboard when it is wider than the page (10 participants)', async () => {
      const fixture = render(ranking, [questionTitle(), questionResultSummary()]);

      await fixture.whenStable();

      const scroller = element(fixture).querySelector('[data-testid="detail-scroll"]');
      expect(scroller?.getAttribute('tabindex')).toBe('0');
      expect(scroller?.getAttribute('role')).toBe('region');
      expect(scroller?.getAttribute('aria-labelledby')).toBe(element(fixture).querySelector('[data-testid="detail-title"]')?.id);
      expect(scroller?.querySelector('table')).not.toBeNull();
    });
  });

  describe('the per-question detail of a game resumed by "Voir" (CA-45, decision #306)', () => {
    // La partie est reprise au sync `OPEN` d'indice `k` (la prochaine question), puis jouée jusqu'à `game_completed`.
    const renderResumed = async (k: number, played: Record<string, unknown>[]) => {
      incoming = new Subject<string>();
      TestBed.configureTestingModule({
        providers: [
          provideRouter([{ path: 'games/new', component: AnotherPage }]),
          { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        ],
      });
      const resumed = TestBed.inject(GameStateService).resumeOpenGame('game-1');
      incoming.next(JSON.stringify(fullSync({ status: 'OPEN', question_index: k })));
      await resumed;
      played.forEach(message => incoming.next(JSON.stringify(message)));
      incoming.next(JSON.stringify(gameCompleted({ ranking })));
      return TestBed.createComponent(GameResults);
    };
    const playedAt = (index: number) => [questionTitle({ question_index: index }), questionResultSummary()];

    it('says, right under the title, at which question the game was resumed and that the questions before are not known', async () => {
      const fixture = await renderResumed(2, playedAt(2));

      await fixture.whenStable();

      const title = element(fixture).querySelector('[data-testid="detail-title"]');
      expect(title?.nextElementSibling?.getAttribute('data-testid')).toBe('detail-resumed');
      expect(textsOf(fixture, 'detail-resumed')).toEqual(['Partie reprise à la question 3 : le détail des questions précédentes n\'est pas connu.']);
      expect(textsOf(fixture, 'detail-row-number')).toEqual(['Q3']);
    });

    it('says nothing of a resume taken up before the first question: nothing was lost (decision #306 (b))', async () => {
      const fixture = await renderResumed(0, playedAt(0));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="detail-resumed"]')).toBeNull();
      expect(textsOf(fixture, 'detail-row-number')).toEqual(['Q1']);
    });

    it('names the second question for a game resumed after the first one, the other side of the bound', async () => {
      const fixture = await renderResumed(1, playedAt(1));

      await fixture.whenStable();

      expect(textsOf(fixture, 'detail-resumed')).toEqual(['Partie reprise à la question 2 : le détail des questions précédentes n\'est pas connu.']);
    });

    it('is hidden with the section when no question was played after the resume', async () => {
      const fixture = await renderResumed(2, []);

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="detail-section"]')).toBeNull();
      expect(element(fixture).textContent).not.toContain('Partie reprise');
    });

    it('says nothing of a resume for a game played from start to end', async () => {
      const fixture = render(ranking, [questionTitle(), questionResultSummary()]);

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="detail-resumed"]')).toBeNull();
    });
  });

  // `/games/:id/results` : la partie est relue du hub, jamais de la mémoire (US-ANG-008 CA-41, CA-43).
  describe('the results of a game read from the hub (CA-43)', () => {
    const hubResults: GameResultsData = {
      status: 'COMPLETED',
      ranking: [
        { rank: 1, order: 2, name: 'Tom', score: 30, totalTimeMs: 6000 },
        { rank: 2, order: 1, name: 'Léa', score: 10, totalTimeMs: 11000 },
        { rank: 3, order: 3, name: 'Max', score: 0, totalTimeMs: 0 },
      ],
      questions: [
        { questionId: 'question-1', answers: [{ participantOrder: 2, answer: 'A', pointsEarned: 10 }, { participantOrder: 1, answer: 'B', pointsEarned: 0 }] },
        { questionId: 'question-2', answers: [{ participantOrder: 2, answer: 'SPEED_WIN', pointsEarned: 20 }] },
      ],
    };
    const contents: Record<string, Partial<QuestionContent>> = {
      'question-1': { type: 'MCQ', title: 'Capitale de la France ?', choices: ['Paris', 'Lyon', 'Nice', 'Lille'], correctAnswer: 'Paris' },
      'question-2': { type: 'SPEED', title: 'Qui a écrit Hamlet ?', correctAnswer: 'Shakespeare' },
    };
    let getResults: ReturnType<typeof vi.fn<(id: string) => Promise<GameResultsData>>>;
    let read: ReturnType<typeof vi.fn<(id: string) => unknown>>;

    // Le state porte une partie jouée en direct, terminée avec un autre classement : l'écran ne doit lire que le hub.
    const renderHistory = async (resumeAt?: number) => {
      incoming = new Subject<string>();
      TestBed.configureTestingModule({
        providers: [
          provideRouter([{ path: 'games/new', component: AnotherPage }]),
          { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'game-1' }) } } },
          { provide: GameService, useValue: { getResults } },
          { provide: QuestionService, useValue: { read } },
          { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        ],
      });
      TestBed.inject(GameStateService);
      if (resumeAt !== undefined) {
        const resumed = TestBed.inject(GameStateService).resumeOpenGame('game-1');
        incoming.next(JSON.stringify(fullSync({ status: 'OPEN', question_index: resumeAt })));
        await resumed;
      }
      incoming.next(JSON.stringify(gameCompleted({ ranking })));
      const fixture = TestBed.createComponent(GameResults);
      await fixture.whenStable();
      return fixture;
    };

    beforeEach(() => {
      getResults = vi.fn(() => Promise.resolve(hubResults));
      read = vi.fn((id: string) => of(contents[id]));
    });

    it('asks the hub for the results of the game of the address, and for each question once, in the order of the quiz', async () => {
      await renderHistory();

      expect(getResults).toHaveBeenCalledExactlyOnceWith('game-1');
      expect(read.mock.calls).toEqual([['question-1'], ['question-2']]);
    });

    it('shows the podium and the ranking of the hub, not those of a game played live', async () => {
      const fixture = await renderHistory();
      fixture.detectChanges();

      expect(textsOf(fixture, 'podium-name')).toEqual(['Tom', 'Léa', 'Max']);
      expect(textsOf(fixture, 'ranking-score')).toEqual(['30 pts', '10 pts', '0 pts']);
      expect(textsOf(fixture, 'ranking-time')).toEqual(['6,0 s', '11,0 s', '0,0 s']);
    });

    it('shows the detail by question with the titles and the types read from the questions', async () => {
      const fixture = await renderHistory();
      fixture.detectChanges();

      expect(textsOf(fixture, 'detail-row-number')).toEqual(['Q1', 'Q2']);
      expect(textsOf(fixture, 'detail-row-title')).toEqual(['Capitale de la France ?', 'Qui a écrit Hamlet ?']);
      expect(textsOf(fixture, 'detail-row-type')).toEqual(['MCQ', 'SPEED']);
      const cells = Array.from(element(fixture).querySelectorAll('[data-testid="detail-cell"]')).map(cell => [cell.getAttribute('data-tone'), cell.textContent?.trim()]);
      expect(cells).toEqual([
        ['success', '+10'], ['danger', '0'], ['neutral', '–'],
        ['success', '+20'], ['neutral', '0'], ['neutral', '0'],
      ]);
    });

    it('shows the ranking and no detail when the hub lists no question', async () => {
      getResults.mockResolvedValue({ ...hubResults, questions: [] });

      const fixture = await renderHistory();
      fixture.detectChanges();

      expect(textsOf(fixture, 'ranking-name')).toEqual(['Tom', 'Léa', 'Max']);
      expect(element(fixture).querySelector('[data-testid="detail-section"]')).toBeNull();
    });

    it('says nothing of a resume kept in memory: the hub gives the whole game', async () => {
      const fixture = await renderHistory(2);
      fixture.detectChanges();

      expect(textsOf(fixture, 'detail-row-number')).toEqual(['Q1', 'Q2']);
      expect(element(fixture).querySelector('[data-testid="detail-resumed"]')).toBeNull();
    });

    it('shows a loading status, and nothing of the game played live, until the hub has answered', async () => {
      getResults.mockReturnValue(new Promise(() => {}));

      const fixture = await renderHistory();
      fixture.detectChanges();

      expect(element(fixture).querySelector('[data-testid="results-loading"]')?.getAttribute('role')).toBe('status');
      expect(element(fixture).querySelector('[data-testid="podium"]')).toBeNull();
      expect(element(fixture).querySelector('[data-testid="ranking"]')).toBeNull();
    });

    it('replaces the loading status by the screen once the hub has answered', async () => {
      const fixture = await renderHistory();
      fixture.detectChanges();

      expect(element(fixture).querySelector('[data-testid="results-loading"]')).toBeNull();
      expect(element(fixture).querySelector('[data-testid="results-error"]')).toBeNull();
    });

    it('says the results cannot be loaded, as an alert and without podium, when the hub refuses them', async () => {
      getResults.mockRejectedValue(new Error('refused'));

      const fixture = await renderHistory();
      fixture.detectChanges();

      const error = element(fixture).querySelector('[data-testid="results-error"]');
      expect(error?.getAttribute('role')).toBe('alert');
      expect(error?.textContent?.trim()).toBe('Impossible de charger les résultats de la partie.');
      expect(element(fixture).querySelector('[data-testid="results-loading"]')).toBeNull();
      expect(element(fixture).querySelector('[data-testid="podium"]')).toBeNull();
    });

    it('says the same when a question of the game cannot be read: a detail with a missing title is not shown', async () => {
      read.mockImplementation((id: string) => id === 'question-2' ? throwError(() => new Error('refused')) : of(contents[id]));

      const fixture = await renderHistory();
      fixture.detectChanges();

      expect(element(fixture).querySelector('[data-testid="results-error"]')).not.toBeNull();
      expect(element(fixture).querySelector('[data-testid="detail-section"]')).toBeNull();
    });

    it('titles the screen "Résultats finaux" and adds no note when the game is completed', async () => {
      const fixture = await renderHistory();
      fixture.detectChanges();

      expect(textsOf(fixture, 'page-title')).toEqual(['Résultats finaux']);
      expect(element(fixture).querySelector('[data-testid="results-partial"]')).toBeNull();
    });

    describe('a game interrupted by an error (hub decision #297)', () => {
      beforeEach(() => {
        getResults.mockResolvedValue({ ...hubResults, status: 'IN_ERROR' });
      });

      it('titles the screen "Résultats partiels" and says that only the questions played are counted', async () => {
        const fixture = await renderHistory();
        fixture.detectChanges();

        expect(textsOf(fixture, 'page-title')).toEqual(['Résultats partiels']);
        expect(textsOf(fixture, 'results-partial')).toEqual(['Partie interrompue par une erreur serveur : seules les questions jouées sont comptées.']);
      });

      it('shows the podium, the ranking and the detail of the questions played like those of a completed game', async () => {
        const fixture = await renderHistory();
        fixture.detectChanges();

        expect(textsOf(fixture, 'podium-name')).toEqual(['Tom', 'Léa', 'Max']);
        expect(textsOf(fixture, 'detail-row-number')).toEqual(['Q1', 'Q2']);
      });

      it('shows the ranking at zero and no detail when no question was recorded before the error', async () => {
        getResults.mockResolvedValue({ status: 'IN_ERROR', ranking: hubResults.ranking.map(entry => ({ ...entry, score: 0, totalTimeMs: 0 })), questions: [] });

        const fixture = await renderHistory();
        fixture.detectChanges();

        expect(textsOf(fixture, 'ranking-score')).toEqual(['0 pts', '0 pts', '0 pts']);
        expect(element(fixture).querySelector('[data-testid="detail-section"]')).toBeNull();
        expect(textsOf(fixture, 'results-partial')).toHaveLength(1);
      });
    });

    it('never asks the hub for the results of a game played live', async () => {
      const fixture = render();
      await fixture.whenStable();

      expect(getResults).not.toHaveBeenCalled();
    });
  });
});
