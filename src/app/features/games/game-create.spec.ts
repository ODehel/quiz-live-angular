import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, Observable, of } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { TIMER } from '../../core/timer/timer';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { QuizService, QuizSummary } from '../quizzes/quiz.service';
import { GameCreate } from './game-create';
import { GameService } from './game.service';

@Component({ template: '' })
class LobbyPage {}

describe('GameCreate', () => {
  const quizzes: QuizSummary[] = [
    { id: 'quiz-1', name: 'Géographie' },
    { id: 'quiz-2', name: 'Cinéma' },
  ];
  let list: ReturnType<typeof vi.fn<() => Observable<QuizSummary[]>>>;
  let create: ReturnType<typeof vi.fn<GameService['create']>>;

  const render = (answer: Observable<QuizSummary[]> = of(quizzes)) => {
    list = vi.fn(() => answer);
    create = vi.fn<GameService['create']>(() => new Promise<never>(() => {}));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pilot/lobby', component: LobbyPage }]),
        { provide: TIMER, useValue: { schedule: vi.fn() } },
        { provide: QuizService, useValue: { list } },
        { provide: GameService, useValue: { create } },
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: NEVER, send: () => {} }) },
      ],
    });
    stubIconIn(GameCreate);
    return TestBed.createComponent(GameCreate);
  };

  const element = (fixture: ComponentFixture<GameCreate>) => fixture.nativeElement as HTMLElement;
  const textOf = (fixture: ComponentFixture<GameCreate>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();
  const optionsOf = (fixture: ComponentFixture<GameCreate>) =>
    Array.from(element(fixture).querySelectorAll<HTMLOptionElement>('[data-testid="quiz-select"] option'));

  describe('the quiz select', () => {
    it('asks the hub for the quizzes once, and offers the name of each after the placeholder', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(list).toHaveBeenCalledTimes(1);
      expect(optionsOf(fixture).map(option => option.textContent?.trim()))
        .toEqual(['— Sélectionner un quiz —', 'Géographie', 'Cinéma']);
    });

    it('shows the placeholder, which cannot be picked, until a quiz is chosen', async () => {
      const fixture = render();

      await fixture.whenStable();

      const select = element(fixture).querySelector<HTMLSelectElement>('[data-testid="quiz-select"]');
      expect(optionsOf(fixture)[0].disabled).toBe(true);
      expect(select?.selectedIndex).toBe(0);
    });
  });

  describe('when the hub has no quiz', () => {
    it('says "Aucun quiz disponible"', async () => {
      const fixture = render(of([]));

      await fixture.whenStable();

      expect(textOf(fixture, 'no-quiz')).toBe('Aucun quiz disponible');
    });

    it('does not say it before the hub has answered', async () => {
      const fixture = render(NEVER);

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="no-quiz"]')).toBeNull();
    });
  });
});
