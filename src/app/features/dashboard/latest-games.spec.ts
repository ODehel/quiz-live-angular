import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject } from 'rxjs';
import { GameListPage, GameService } from '../games/game.service';
import { QuizService, QuizSummary } from '../quizzes/quiz.service';
import { LatestGames } from './latest-games';

describe('LatestGames', () => {
  let getAll: ReturnType<typeof vi.fn>;

  const pageOf = (games: GameListPage['games']): GameListPage => ({ games, page: 1, total: games.length, totalPages: 1 });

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
    return TestBed.createComponent(LatestGames);
  };

  it('asks the hub for the first page of the games, 4 to the page, and for the quizzes, both at once (002 CA-1)', async () => {
    const games = new Subject<GameListPage>();
    const quizzes = new Subject<QuizSummary[]>();

    const fixture: ComponentFixture<LatestGames> = render(games, quizzes);
    await fixture.whenStable();

    expect(getAll).toHaveBeenCalledExactlyOnceWith(1, 4);
    expect(games.observed).toBe(true);
    expect(quizzes.observed).toBe(true);
  });
});
