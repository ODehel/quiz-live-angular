import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { QuizService, QuizSummary } from '../quizzes/quiz.service';
import { GameListPage, GameService } from './game.service';
import { GameList } from './game-list';

describe('GameList', () => {
  const pageOf = (games: GameListPage['games'], paging: Partial<Omit<GameListPage, 'games'>> = {}): GameListPage => ({
    games, page: 1, total: games.length, totalPages: 1, ...paging,
  });

  const render = (
    games: Observable<GameListPage> = of(pageOf([])),
    quizzes: Observable<QuizSummary[]> = of([]),
  ) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: GameService, useValue: { getAll: () => games } },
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
});
