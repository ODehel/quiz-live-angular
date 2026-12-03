import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject } from 'rxjs';
import { QuizService, QuizSummary } from '../quizzes/quiz.service';
import { GameListPage, GameService } from './game.service';
import { GameList } from './game-list';

describe('GameList', () => {
  let getAll: ReturnType<typeof vi.fn>;

  const pageOf = (games: GameListPage['games'], paging: Partial<Omit<GameListPage, 'games'>> = {}): GameListPage => ({
    games, page: 1, total: games.length, totalPages: 1, ...paging,
  });

  const render = (
    games: Observable<GameListPage> = of(pageOf([])),
    quizzes: Observable<QuizSummary[]> = of([]),
  ) => {
    getAll = vi.fn(() => games);
    TestBed.configureTestingModule({
      providers: [
        { provide: GameService, useValue: { getAll } },
        { provide: QuizService, useValue: { list: () => quizzes } },
      ],
    });
    return TestBed.createComponent(GameList);
  };

  const element = (fixture: ComponentFixture<GameList>) => fixture.nativeElement as HTMLElement;

  it('is titled "Parties"', async () => {
    const fixture = render();

    await fixture.whenStable();

    expect(element(fixture).querySelector('[data-testid="games-title"]')?.textContent?.trim()).toBe('Parties');
  });

  describe('loading', () => {
    it('asks the hub for the first page of the games and for the quizzes, both at once', async () => {
      const games = new Subject<GameListPage>();
      const quizzes = new Subject<QuizSummary[]>();

      const fixture = render(games, quizzes);
      await fixture.whenStable();

      expect(getAll).toHaveBeenCalledWith(1);
      expect(games.observed).toBe(true);
      expect(quizzes.observed).toBe(true);
    });
  });
});
