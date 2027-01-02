import { importProvidersFrom, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Armchair, ArrowLeft, ArrowRight, BarChart3, Check, CheckCircle, CheckCircle2, CircleDot, Drum, GripVertical, Hourglass, Image, List, Lock, LucideAngularModule, Move, Music, Pause, ShieldCheck, Timer, TimerOff, Trophy, Users, Volume2, WifiOff, X, Zap } from 'lucide-angular';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { MONOTONIC_CLOCK } from '../../core/clock/monotonic-clock';
import { GameService } from '../../core/games/game.service';
import { GameStateService } from '../../core/game-state/game-state.service';
import { fullSync, gameAt } from '../../core/game-state/game-state.test-helpers';
import { QuestionContent, QuestionService } from '../../core/questions/question.service';
import { QuizService } from '../../core/quizzes/quiz.service';
import { SoundService } from '../../core/sounds/sound.service';
import { ThemeService } from '../../core/themes/theme.service';
import { TIMER } from '../../core/timer/timer';
import { ToastService } from '../../core/toast/toast.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { Play } from './play';

const mcq: QuestionContent = {
  type: 'MCQ', themeId: 'theme-1', title: 'Quelle est la capitale de la France ?', choices: ['Berlin', 'Paris', 'Rome', 'Madrid'], correctAnswer: 'B', level: 1, timeLimit: 20, points: 10,
  imagePath: null, audioPath: null,
};
const speed: QuestionContent = { type: 'SPEED', themeId: 'theme-1', title: 'Quel océan est le plus grand ?', correctAnswer: 'Le Pacifique', level: 1, timeLimit: 30, points: 10, imagePath: null, audioPath: null };

// Un rechargement de la page en pleine partie : le sync du hub ne dit pas la question, l'écran la relit du quiz (décision #346).
describe('Play, a game in a question found again after a reload (decision #346)', () => {
  let incoming: Subject<string>;
  let readQuestion: ReturnType<typeof vi.fn<QuestionService['read']>>;

  const configure = (read: QuestionService['read'] = () => of(mcq)) => {
    incoming = new Subject<string>();
    readQuestion = vi.fn<QuestionService['read']>(read);
    TestBed.configureTestingModule({
      providers: [
        importProvidersFrom(LucideAngularModule.pick({ Armchair, ArrowLeft, ArrowRight, BarChart3, Check, CheckCircle, CheckCircle2, CircleDot, Drum, Hourglass, List, Lock, Pause, ShieldCheck, Timer, TimerOff, Trophy, GripVertical, Image, Move, Music, Users, Volume2, WifiOff, X, Zap })),
        provideRouter([]),
        { provide: GameService, useValue: { delete: () => new Promise<never>(() => {}) } },
        { provide: ConfirmationService, useValue: { ask: () => Promise.resolve(true) } },
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        { provide: WebSocketService, useValue: { send: () => true, isConnected: signal(true).asReadonly() } },
        { provide: QuizService, useValue: { getById: () => of({ name: 'Géographie', question_ids: ['question-1', 'question-2', 'question-3'] }) } },
        { provide: QuestionService, useValue: { getById: () => of({ correct_answer: 'B', points: 10, theme_id: 'theme-1' }), read: readQuestion } },
        { provide: ThemeService, useValue: { getById: () => of({ name: 'Géographie' }) } },
        { provide: SoundService, useValue: { getAll: () => of({ data: [], page: 1, limit: 100, total: 0, total_pages: 0 }) } },
        { provide: MONOTONIC_CLOCK, useValue: { now: () => 0 } },
        { provide: TIMER, useValue: { schedule: () => () => undefined } },
      ],
    });
  };
  const reloadedAt = (status: string, changes: Record<string, unknown> = {}) =>
    incoming.next(JSON.stringify(fullSync({
      status,
      question_index: 1,
      participants: [{ order: 1, name: 'Léa', cumulative_score: 30, buzzer_username: 'quiz_buzzer_01' }, { order: 2, name: 'Tom', cumulative_score: 0, buzzer_username: 'quiz_buzzer_02' }],
      ...changes,
    })));
  const render = async (): Promise<ComponentFixture<Play>> => {
    const fixture = TestBed.createComponent(Play);
    await fixture.whenStable();
    return fixture;
  };
  const textOf = (fixture: ComponentFixture<Play>, testId: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();
  const textsOf = (fixture: ComponentFixture<Play>, testId: string) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());

  it('reads the question of the quiz at the index the hub is at', async () => {
    configure();
    TestBed.inject(GameStateService);
    reloadedAt('QUESTION_OPEN');

    await render();

    expect(readQuestion).toHaveBeenCalledExactlyOnceWith('question-2');
  });

  it('shows the title and the choices of an MCQ in the vote', async () => {
    configure();
    TestBed.inject(GameStateService);
    reloadedAt('QUESTION_OPEN');

    const fixture = await render();

    expect(textOf(fixture, 'question-title')).toBe('Quelle est la capitale de la France ?');
    expect(textsOf(fixture, 'choice-text')).toEqual(['Berlin', 'Paris', 'Rome', 'Madrid']);
  });

  it('shows the title of a SPEED question that a buzzer holds', async () => {
    configure(() => of(speed));
    TestBed.inject(GameStateService);
    reloadedAt('QUESTION_BUZZED', { remaining_seconds: 14 });

    const fixture = await render();

    expect(textOf(fixture, 'question-title')).toBe('Quel océan est le plus grand ?');
  });

  it('counts down from the seconds that the hub says are left on an open SPEED question', async () => {
    configure(() => of(speed));
    TestBed.inject(GameStateService);
    reloadedAt('QUESTION_OPEN', { remaining_seconds: 14, started_at: '2026-12-31T10:00:00.000Z', time_limit: 30 });

    const fixture = await render();

    expect(textOf(fixture, 'chrono')).toBe('14s');
    expect(textOf(fixture, 'chrono-limit')).toBe('/ 30s');
  });

  it('shows the votes received before the reload (decision #350)', async () => {
    configure();
    TestBed.inject(GameStateService);
    reloadedAt('QUESTION_OPEN', { connected_buzzers: ['quiz_buzzer_01', 'quiz_buzzer_02'], all_answered: false, player_answers: [{ participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200 }] });

    const fixture = await render();

    expect(textOf(fixture, 'answer-count')).toBe('1 / 2 ont voté');
  });

  it('names the buzzer that held the SPEED question before the reload (decision #350)', async () => {
    configure(() => of(speed));
    TestBed.inject(GameStateService);
    reloadedAt('QUESTION_BUZZED', { remaining_seconds: 14, invalidated_orders: [], buzz_holder: { buzzer_username: 'quiz_buzzer_02', participant_order: 2, participant_name: 'Tom' } });

    const fixture = await render();

    expect(textOf(fixture, 'current-buzzer')).toBe('Tom');
  });

  it('reads the question of the hub when it moved to another one during a cut (decision #350)', async () => {
    configure();
    const gameState = TestBed.inject(GameStateService);
    gameAt(gameState, message => incoming.next(JSON.stringify(message)), 'QUESTION_CLOSED');
    const fixture = await render();

    reloadedAt('QUESTION_OPEN', { question_index: 2 });
    await fixture.whenStable();

    expect(readQuestion).toHaveBeenCalledExactlyOnceWith('question-3');
    expect(textOf(fixture, 'question-title')).toBe('Quelle est la capitale de la France ?');
  });

  it('tells the master when the question cannot be read, and leaves the game in memory playable', async () => {
    configure(() => throwError(() => new Error('hub down')));
    const gameState = TestBed.inject(GameStateService);
    reloadedAt('QUESTION_CLOSED');

    await render();

    expect(TestBed.inject(ToastService).notifications()).toEqual([{ message: 'La question n\'a pas pu être relue', type: 'error', duration: 4000 }]);
    expect(gameState.isPiloting()).toBe(true);
  });

  it('reads nothing when the game was not reloaded: the question is known from the hub', async () => {
    configure();
    const gameState = TestBed.inject(GameStateService);
    gameAt(gameState, message => incoming.next(JSON.stringify(message)), 'QUESTION_OPEN');

    await render();

    expect(readQuestion).not.toHaveBeenCalled();
  });
});
