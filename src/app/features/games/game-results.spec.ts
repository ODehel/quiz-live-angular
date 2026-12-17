import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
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
});
