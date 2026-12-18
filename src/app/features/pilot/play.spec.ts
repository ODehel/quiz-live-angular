import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { importProvidersFrom } from '@angular/core';
import { Armchair, ArrowLeft, ArrowRight, BarChart3, Check, CheckCircle, CheckCircle2, CircleDot, Drum, Hourglass, List, Lock, LucideAngularModule, Pause, ShieldCheck, Timer, TimerOff, Trophy, GripVertical, Move, Users, Volume2, WifiOff, X, Zap } from 'lucide-angular';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { MONOTONIC_CLOCK } from '../../core/clock/monotonic-clock';
import { GameStateService } from '../../core/game-state/game-state.service';
import { buzzLocked, buzzUnlocked, gameCompleted, intermediateRanking, playerAnswered, questionChoices, questionOpen, questionResultSummary, questionTitle, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
import { TIMER } from '../../core/timer/timer';
import { ToastService } from '../../core/toast/toast.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { GameService } from '../../core/games/game.service';
import { QuestionService } from '../../core/questions/question.service';
import { QuizService } from '../../core/quizzes/quiz.service';
import { SoundService } from '../../core/sounds/sound.service';
import { ThemeService } from '../../core/themes/theme.service';
import { Play } from './play';

@Component({ template: '' })
class AnotherPage {}

// Une question lue du hub (`GET /api/v1/questions/:id`), telle que `QuestionService.getById` la donne : sa réponse, ses points, son thème.
const detail = (correct_answer: string, changes: { points?: number; theme_id?: string } = {}) => ({ correct_answer, points: 10, theme_id: 'theme-1', ...changes });

describe('Play', () => {
  let incoming: Subject<string>;
  let send: ReturnType<typeof vi.fn>;
  let getById: ReturnType<typeof vi.fn<QuizService['getById']>>;
  let getQuestion: ReturnType<typeof vi.fn<QuestionService['getById']>>;
  let getTheme: ReturnType<typeof vi.fn<ThemeService['getById']>>;
  let remove: ReturnType<typeof vi.fn<GameService['delete']>>;
  let ask: ReturnType<typeof vi.fn<ConfirmationService['ask']>>;
  let schedule: ReturnType<typeof vi.fn<(callback: () => void, delay: number) => void>>;
  let nowMs: number;

  // Une partie démarrée de deux participants, comme le lobby la laisse : `OPEN`, aucune question encore posée.
  const configure = (
    quiz: ReturnType<QuizService['getById']> = of({ name: 'Géographie', question_ids: ['question-1', 'question-2', 'question-3'] }),
    question: ReturnType<QuestionService['getById']> = of(detail('Le Pacifique')),
    theme: ReturnType<ThemeService['getById']> = of({ name: 'Géographie' }),
  ) => {
    incoming = new Subject<string>();
    send = vi.fn();
    schedule = vi.fn();
    nowMs = 0;
    getById = vi.fn<QuizService['getById']>(() => quiz);
    getQuestion = vi.fn<QuestionService['getById']>(() => question);
    getTheme = vi.fn<ThemeService['getById']>(() => theme);
    remove = vi.fn<GameService['delete']>(() => new Promise<never>(() => {}));
    ask = vi.fn<ConfirmationService['ask']>(() => Promise.resolve(true));
    TestBed.configureTestingModule({
      providers: [
        importProvidersFrom(LucideAngularModule.pick({ Armchair, ArrowLeft, ArrowRight, BarChart3, Check, CheckCircle, CheckCircle2, CircleDot, Drum, Hourglass, List, Lock, Pause, ShieldCheck, Timer, TimerOff, Trophy, GripVertical, Move, Users, Volume2, WifiOff, X, Zap })),
        provideRouter([{ path: 'pilot/play', component: Play }, { path: 'pilot/results', component: AnotherPage }, { path: 'dashboard', component: AnotherPage }]),
        { provide: GameService, useValue: { delete: remove } },
        { provide: ConfirmationService, useValue: { ask } },
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        { provide: WebSocketService, useValue: { send } },
        { provide: QuizService, useValue: { getById } },
        { provide: QuestionService, useValue: { getById: getQuestion } },
        { provide: ThemeService, useValue: { getById: getTheme } },
        { provide: SoundService, useValue: { getAll: () => of({ data: [], page: 1, limit: 100, total: 0, total_pages: 0 }) } },
        { provide: MONOTONIC_CLOCK, useValue: { now: () => nowMs } },
        { provide: TIMER, useValue: { schedule } },
      ],
    });
    const gameState = TestBed.inject(GameStateService);
    gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
    gameState.applyStart({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }, { order: 2, buzzer_username: 'quiz_buzzer_02' }] });
  };
  const render = (quiz?: ReturnType<QuizService['getById']>, question?: ReturnType<QuestionService['getById']>, theme?: ReturnType<ThemeService['getById']>) => {
    configure(quiz, question, theme);
    return TestBed.createComponent(Play);
  };
  const element = (fixture: ComponentFixture<Play>) => fixture.nativeElement as HTMLElement;
  const click = async (fixture: ComponentFixture<Play>, testId: string) => {
    element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
    await fixture.whenStable();
  };
  const textsOf = (fixture: ComponentFixture<Play>, testId: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());

  it('shows the participants on the table before the first question (CA-77)', async () => {
    const fixture = render();

    await fixture.whenStable();

    expect(textsOf(fixture, 'seat-name')).toEqual(['Léa', 'Tom']);
  });

  it('gives the table the points of the question: the potential gain of the buzzer (CA-79)', async () => {
    const fixture = render(undefined, of(detail('Le Pacifique', { points: 40 })));
    incoming.next(JSON.stringify({ type: 'buzzer_connected', username: 'quiz_buzzer_02' }));
    incoming.next(JSON.stringify(questionOpen()));
    incoming.next(JSON.stringify(buzzLocked()));

    await fixture.whenStable();

    expect(textsOf(fixture, 'seat-gain')).toEqual(['Gain potentiel +40 pts']);
  });

  describe('the layout of the page (CA-71)', () => {
    // Les blocs posés directement sur la page, dans l'ordre, la bande question en tête.
    const blocks = (fixture: ComponentFixture<Play>) =>
      Array.from(element(fixture).children).map(child => child.classList.item(0) ?? child.tagName.toLowerCase());
    // Sous la bande : la table à gauche, la colonne de droite et ses panneaux.
    const zones = (fixture: ComponentFixture<Play>) => {
      const zone = element(fixture).querySelector(':scope > .zones');
      return Array.from(zone?.children ?? []).map(child =>
        child.classList.contains('right-col') ? ['right-col', ...Array.from(child.children).map(panel => panel.tagName.toLowerCase())] : child.tagName.toLowerCase());
    };

    it.each([
      { moment: 'before the first question', messages: [] as Record<string, unknown>[], next: false },
      { moment: 'at the title of an MCQ question', messages: [questionTitle()], next: false },
      { moment: 'during the vote', messages: [questionTitle(), questionChoices()], next: false },
      { moment: 'once the MCQ question is corrected', messages: [questionTitle(), questionChoices(), questionResultSummary()], next: false },
      { moment: 'while a SPEED question is open', messages: [questionOpen()], next: false },
      { moment: 'once a buzzer holds a SPEED question', messages: [questionOpen(), buzzLocked()], next: false },
      { moment: 'once a SPEED question is closed', messages: [questionOpen(), buzzLocked(), speedResultSummary()], next: false },
      { moment: 'between two questions', messages: [questionTitle(), questionChoices(), questionResultSummary()], next: true },
    ])('puts the table on the left and, in the right column, the ranking above the sound panel, under the band, $moment (CA-71, CA-83)', async ({ messages, next }) => {
      const fixture = render();
      messages.forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
      if (next) await click(fixture, 'next-question');

      expect(blocks(fixture).at(-1)).toBe('zones');
      expect(zones(fixture)).toEqual(['app-pilot-table', ['right-col', 'app-ranking-panel', 'app-sound-panel']]);
    });

    it('shows no player strip any more (CA-71)', async () => {
      const fixture = render();
      incoming.next(JSON.stringify(questionOpen()));

      await fixture.whenStable();

      expect(element(fixture).querySelector('app-player-list')).toBeNull();
    });
  });

  describe('the sound panel (US-ANG-008 CA-4, US-ANG-005 CA-11 to CA-19)', () => {
    const soundButtons = (fixture: ComponentFixture<Play>) => textsOf(fixture, 'sound-waiting').concat(textsOf(fixture, 'sound-suspense'));

    it('shows the two sound buttons before the first question', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(soundButtons(fixture)).toEqual(['Waiting', 'Suspense']);
    });

    it('keeps them while a question is played', async () => {
      const fixture = render();
      incoming.next(JSON.stringify(questionTitle()));
      await fixture.whenStable();

      expect(soundButtons(fixture)).toEqual(['Waiting', 'Suspense']);
    });

    it('sends the sound through the hub at the click and leaves the game button usable: a sound changes no status, nothing to wait for', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'sound-suspense');

      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_system_sound', sound_id: 'SUSPENSE' });
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')?.disabled).toBe(false);
    });

    it('tells the master with a discreet toast when the hub does not know the sound (CA-14)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await click(fixture, 'sound-waiting');

      incoming.next(JSON.stringify({ type: 'error', code: 'UNKNOWN_SYSTEM_SOUND', message: 'Unknown system sound identifier.' }));
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([
        { message: 'Son système inconnu du serveur', type: 'error', duration: 4000 },
      ]);
    });

    it.each([
      { code: 'UNKNOWN_SYSTEM_SOUND', message: 'Unknown system sound identifier.', ca: 'CA-14' },
      { code: 'SOUND_NOT_FOUND', message: 'Sound not found.', ca: 'CA-19' },
    ])('leaves a pending game command waiting on $code: the refusal of a sound answers the sound, not the command ($ca)', async ({ code, message }) => {
      const fixture = render();
      await fixture.whenStable();
      await click(fixture, 'trigger-title');

      incoming.next(JSON.stringify({ type: 'error', code, message }));
      await fixture.whenStable();

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')?.disabled).toBe(true);
    });

    it('tells the master with a toast when the hub no longer knows the jingle sent (US-ANG-005 CA-19)', async () => {
      const fixture = render();
      await fixture.whenStable();

      incoming.next(JSON.stringify({ type: 'error', code: 'SOUND_NOT_FOUND', message: 'Sound not found.' }));
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([
        { message: 'Jingle introuvable sur le serveur', type: 'error', duration: 4000 },
      ]);
    });
  });

  describe('between two questions (CA-5)', () => {
    it('asks the hub for the title of the next question at the click on "Déclencher la question"', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'trigger-title');

      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_title' });
    });

    it('disables the button after the click, so that a second click sends nothing (CA-10)', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'trigger-title');
      await click(fixture, 'trigger-title');

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')?.disabled).toBe(true);
      expect(send).toHaveBeenCalledTimes(1);
    });
  });

  describe('before the first question (CA-5, decision #217)', () => {
    const triggerButton = (fixture: ComponentFixture<Play>) => element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]');
    const summary = (fixture: ComponentFixture<Play>) => element(fixture).querySelector('[data-testid="quiz-summary"]');

    it('offers "Lancer la première question", over the name of the quiz and its number of questions', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(triggerButton(fixture)?.textContent?.trim()).toBe('Lancer la première question');
      expect(textsOf(fixture, 'quiz-name')).toEqual(['Géographie']);
      expect(textsOf(fixture, 'quiz-question-count')).toEqual(['3 questions']);
    });

    it('says "1 question" in the singular for a quiz of one question', async () => {
      const fixture = render(of({ name: 'Éclair', question_ids: ['question-1'] }));

      await fixture.whenStable();

      expect(textsOf(fixture, 'quiz-question-count')).toEqual(['1 question']);
    });

    it('sends trigger_title at the click, as "Déclencher la question" does, and no other message', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'trigger-title');

      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_title' });
    });

    it.each([
      ['is not known yet', NEVER],
      ['could not be read', throwError(() => new Error('boom'))],
    ])('keeps the button usable, without summary, while the quiz %s (decision #217)', async (_situation, quiz) => {
      const fixture = render(quiz);

      await fixture.whenStable();
      await click(fixture, 'trigger-title');

      expect(summary(fixture)).toBeNull();
      expect(triggerButton(fixture)?.textContent?.trim()).toBe('Lancer la première question');
      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_title' });
    });

    it('goes back to "Déclencher la question", without summary, once a question has been played', async () => {
      const fixture = render();
      await fixture.whenStable();
      incoming.next(JSON.stringify(questionTitle()));
      incoming.next(JSON.stringify(questionChoices()));
      incoming.next(JSON.stringify(questionResultSummary()));
      await fixture.whenStable();
      await click(fixture, 'next-question');

      expect(triggerButton(fixture)?.textContent?.trim()).toBe('Déclencher la question');
      expect(summary(fixture)).toBeNull();
    });
  });

  describe('during an MCQ question (CA-2)', () => {
    it('shows the MCQ controls, and no more "Déclencher la question", as soon as the title arrives', async () => {
      const fixture = render();

      incoming.next(JSON.stringify(questionTitle({ title: 'Capitale de la France ?' })));
      await fixture.whenStable();

      expect(textsOf(fixture, 'question-title')).toEqual(['Capitale de la France ?']);
      expect(element(fixture).querySelector('[data-testid="trigger-title"]')).toBeNull();
    });

    it('moves to the next question at the click on "Question suivante": the hub is asked, and the screen goes back to OPEN at once (CA-21, decision #135)', async () => {
      const fixture = render();
      [questionTitle(), questionChoices(), questionResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();

      await click(fixture, 'next-question');

      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_next_question' });
      expect(element(fixture).querySelector('[data-testid="trigger-title"]')).not.toBeNull();
    });

    it('leaves "Déclencher la question" enabled after "Question suivante": the hub sends nothing back to wait for (CA-21, decision #135)', async () => {
      const fixture = render();
      [questionTitle(), questionChoices(), questionResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();

      await click(fixture, 'next-question');

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')?.disabled).toBe(false);
    });

    it('goes through the whole chain: next question, trigger the title, then the controls of the new question are enabled again (CA-5, CA-10)', async () => {
      const fixture = render();
      [questionTitle(), questionChoices(), questionResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
      await click(fixture, 'next-question');

      await click(fixture, 'trigger-title');

      expect(send).toHaveBeenLastCalledWith({ type: 'trigger_title' });
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')?.disabled).toBe(true);

      incoming.next(JSON.stringify(questionTitle({ question_index: 1, title: 'Capitale de l\'Italie ?' })));
      await fixture.whenStable();

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="show-choices"]')?.disabled).toBe(false);
    });

    it('goes back to "Question suivante", enabled, when the hub refuses the next question with INVALID_STATE (decision #135)', async () => {
      const fixture = render();
      [questionTitle(), questionChoices(), questionResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
      await click(fixture, 'next-question');

      incoming.next(JSON.stringify({ type: 'error', code: 'INVALID_STATE', message: 'hub text, not shown' }));
      await fixture.whenStable();

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="next-question"]')?.disabled).toBe(false);
      expect(element(fixture).querySelector('[data-testid="trigger-title"]')).toBeNull();
    });

    it('hides the controls of the previous question between two questions: only "Déclencher la question" is left (CA-1, CA-5)', async () => {
      const fixture = render();
      [questionTitle(), questionChoices(), questionResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
      expect(textsOf(fixture, 'question-title')).toHaveLength(1);

      await click(fixture, 'next-question');

      expect(textsOf(fixture, 'question-title')).toEqual([]);
    });

    it('asks the hub for the choices at the click on "Afficher les choix", then waits for them (CA-9, CA-10)', async () => {
      const fixture = render();
      incoming.next(JSON.stringify(questionTitle()));
      await fixture.whenStable();

      await click(fixture, 'show-choices');
      await click(fixture, 'show-choices');

      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_choices' });
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="show-choices"]')?.disabled).toBe(true);
    });

    it('asks the hub for the correction at the click on "Corriger", then waits for it (CA-16)', async () => {
      const fixture = render();
      [questionTitle(), questionChoices(), { type: 'all_answered' }].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();

      await click(fixture, 'correct');
      await click(fixture, 'correct');

      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_correction' });
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="correct"]')?.disabled).toBe(true);
    });
  });

  describe('during a SPEED question (CA-2, CA-23)', () => {
    it('shows the SPEED controls, and no more "Déclencher la question", as soon as the question opens', async () => {
      const fixture = render();

      incoming.next(JSON.stringify(questionOpen({ title: 'Plus grand océan ?' })));
      await fixture.whenStable();

      expect(textsOf(fixture, 'question-title')).toEqual(['Plus grand océan ?']);
      expect(textsOf(fixture, 'chrono')).toEqual(['20s']);
      expect(element(fixture).querySelector('[data-testid="trigger-title"]')).toBeNull();
      expect(element(fixture).querySelector('[data-testid="show-choices"]')).toBeNull();
    });

    it('shows the progression over the quiz, as for an MCQ question', async () => {
      const fixture = render();

      incoming.next(JSON.stringify(questionOpen({ question_index: 2 })));
      await fixture.whenStable();

      expect(textsOf(fixture, 'question-progress')).toEqual(['Question 3 / 3']);
    });
  });

  describe('the decision of the master on a buzz (CA-28, CA-29)', () => {
    const holdByBuzzer = async (fixture: ComponentFixture<Play>) => {
      [questionOpen(), buzzLocked()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
    };
    const disabled = (fixture: ComponentFixture<Play>, testId: string) =>
      element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.disabled;

    it.each([
      ['validate', 'validate_answer'],
      ['invalidate', 'invalidate_answer'],
    ])('sends %s_answer at the click, once, and disables both buttons at once', async (testId, type) => {
      const fixture = render();
      await holdByBuzzer(fixture);

      await click(fixture, testId);
      await click(fixture, 'validate');
      await click(fixture, 'invalidate');

      expect(send).toHaveBeenCalledExactlyOnceWith({ type });
      expect(disabled(fixture, 'validate')).toBe(true);
      expect(disabled(fixture, 'invalidate')).toBe(true);
    });

    it('lets the master decide again, with a toast, when the hub refuses (decision #139)', async () => {
      const fixture = render();
      await holdByBuzzer(fixture);
      await click(fixture, 'validate');

      incoming.next(JSON.stringify({ type: 'error', code: 'INVALID_STATE', message: 'hub text, not shown' }));
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([
        { message: 'Cette action n\'est pas possible dans l\'état actuel de la partie', type: 'error', duration: 4000 },
      ]);
      expect(disabled(fixture, 'validate')).toBe(false);
      expect(disabled(fixture, 'invalidate')).toBe(false);
    });
  });

  describe('from the buzz to the next question (CA-32, CA-34)', () => {
    it('shows the winner when the hub closes the question, then moves to the next question as it does after an MCQ (decision #135)', async () => {
      const fixture = render();
      [questionOpen(), buzzLocked()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
      await click(fixture, 'validate');

      incoming.next(JSON.stringify(speedResultSummary()));
      await fixture.whenStable();
      expect(textsOf(fixture, 'winner')).toEqual(['Tom']);
      await click(fixture, 'next-question');

      expect(send).toHaveBeenLastCalledWith({ type: 'trigger_next_question' });
      expect(element(fixture).querySelector('[data-testid="trigger-title"]')).not.toBeNull();
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')?.disabled).toBe(false);
    });

    it('goes back to "Question suivante", enabled, when the hub refuses the next question with INVALID_STATE (decision #135)', async () => {
      const fixture = render();
      [questionOpen(), buzzLocked(), speedResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
      await click(fixture, 'next-question');

      incoming.next(JSON.stringify({ type: 'error', code: 'INVALID_STATE', message: 'hub text, not shown' }));
      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="next-question"]')).not.toBeNull();
      expect(element(fixture).querySelector('[data-testid="trigger-title"]')).toBeNull();
    });
  });

  describe('the expected answer of a SPEED question (decision #138)', () => {
    const open = async (fixture: ComponentFixture<Play>, changes: Record<string, unknown> = {}) => {
      incoming.next(JSON.stringify(questionOpen(changes)));
      await fixture.whenStable();
    };

    it('reads the question at the index of the quiz, and shows its answer to the master', async () => {
      const fixture = render();

      await open(fixture, { question_index: 1 });

      expect(getQuestion).toHaveBeenCalledExactlyOnceWith('question-2');
      expect(textsOf(fixture, 'expected-answer')).toEqual(['Le Pacifique']);
    });

    it('reads it once per question, not again when a buzzer locks the question, is invalidated or the question closes', async () => {
      const fixture = render();
      await open(fixture);

      [buzzLocked(), buzzUnlocked(), buzzLocked(), speedResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();

      expect(getQuestion).toHaveBeenCalledTimes(1);
      expect(textsOf(fixture, 'expected-answer')).toEqual(['Le Pacifique']);
    });

    it.each([
      ['the question cannot be read', of({ name: 'Géographie', question_ids: ['question-1', 'question-2', 'question-3'] }), throwError(() => new Error('boom'))],
      ['the quiz cannot be read', throwError(() => new Error('boom')), of(detail('Le Pacifique'))],
    ])('shows no answer, and the question all the same, when %s', async (_situation, quiz, question) => {
      const fixture = render(quiz, question);

      await open(fixture);

      expect(textsOf(fixture, 'expected-answer')).toEqual([]);
      expect(textsOf(fixture, 'question-title')).toEqual(['Quel est le plus grand océan ?']);
      expect(textsOf(fixture, 'chrono')).toEqual(['20s']);
    });

    it('keeps the answer of the current question when the answer of an earlier one arrives late', async () => {
      const late = new Subject<ReturnType<typeof detail>>();
      const fixture = render();
      getQuestion.mockReturnValueOnce(late).mockReturnValueOnce(of(detail('L\'Everest')));
      await open(fixture, { question_index: 0 });
      await open(fixture, { question_index: 1, title: 'Plus haut sommet ?' });

      late.next(detail('Le Pacifique'));
      await fixture.whenStable();

      expect(textsOf(fixture, 'expected-answer')).toEqual(['L\'Everest']);
    });

    it('does not show the answer of the previous question while the answer of the new one is on its way', async () => {
      const next = new Subject<ReturnType<typeof detail>>();
      const fixture = render();
      getQuestion.mockReturnValueOnce(of(detail('Le Pacifique'))).mockReturnValueOnce(next);
      await open(fixture, { question_index: 0 });
      expect(textsOf(fixture, 'expected-answer')).toEqual(['Le Pacifique']);
      [buzzLocked(), speedResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
      await click(fixture, 'next-question');

      await open(fixture, { question_index: 1, title: 'Plus haut sommet ?' });

      expect(textsOf(fixture, 'question-title')).toEqual(['Plus haut sommet ?']);
      expect(textsOf(fixture, 'expected-answer')).toEqual([]);
      next.next(detail('L\'Everest'));
      await fixture.whenStable();
      expect(textsOf(fixture, 'expected-answer')).toEqual(['L\'Everest']);
    });
  });

  describe('the progression of the quiz (CA-8, decisions #92 and #96)', () => {
    it('shows the number of the question over the number of questions of the quiz: the hub counts from 0, the master from 1', async () => {
      const fixture = render();

      incoming.next(JSON.stringify(questionTitle({ question_index: 1 })));
      await fixture.whenStable();

      expect(textsOf(fixture, 'question-progress')).toEqual(['Question 2 / 3']);
    });

    it.each([
      ['is not known yet', NEVER],
      ['could not be read', throwError(() => new Error('boom'))],
    ])('shows a dash, and no number alone, while the total %s (decision #96)', async (_situation, quiz) => {
      const fixture = render(quiz);

      incoming.next(JSON.stringify(questionTitle({ question_index: 1 })));
      await fixture.whenStable();

      expect(textsOf(fixture, 'question-progress')).toEqual(['—']);
    });

    it('asks the hub for the quiz once, when the master comes in, whatever happens next', async () => {
      const fixture = render();

      [questionTitle(), questionChoices(), questionResultSummary(), questionTitle({ question_index: 1 })].forEach(message =>
        incoming.next(JSON.stringify(message)),
      );
      await fixture.whenStable();

      expect(getById).toHaveBeenCalledExactlyOnceWith('quiz-1');
    });
  });

  describe('the header and the gauge of a question (CA-51, CA-52, CA-54 to CA-56)', () => {
    const receive = async (fixture: ComponentFixture<Play>, ...messages: Record<string, unknown>[]) => {
      messages.forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
    };
    // Le temps passe de `ms` sur l'horloge monotone, puis le dernier rendez-vous du chrono est tenu.
    const elapse = async (fixture: ComponentFixture<Play>, ms: number) => {
      nowMs += ms;
      schedule.mock.calls.at(-1)?.[0]();
      await fixture.whenStable();
    };
    const textOf = (fixture: ComponentFixture<Play>, testId: string) =>
      element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ').trim();

    it.each([
      ['before the first question', [] as Record<string, unknown>[]],
      ['between two questions', [questionTitle(), questionChoices(), questionResultSummary()]],
    ])('are not there %s: the screen is unchanged (CA-51)', async (_moment, messages) => {
      const fixture = render();
      await receive(fixture, ...messages);
      if (messages.length > 0) await click(fixture, 'next-question');

      expect(element(fixture).querySelector('app-pilot-header')).toBeNull();
      expect(element(fixture).querySelector('app-chrono')).toBeNull();
    });

    it('share one card above the stage: the gauge on the line of the header (CA-72)', async () => {
      const fixture = render();

      await receive(fixture, questionTitle());

      const header = element(fixture).querySelector('app-pilot-header');
      const gauge = element(fixture).querySelector('app-chrono');
      const stage = element(fixture).querySelector('.stage');
      expect(header?.parentElement).toBe(stage?.parentElement);
      expect(gauge?.parentElement).toBe(header);
      expect(header!.compareDocumentPosition(stage!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('show an MCQ title with its type and its place in the quiz, and a full gauge that waits for the choices (CA-51, CA-55)', async () => {
      const fixture = render();

      await receive(fixture, questionTitle({ question_index: 1, time_limit: 25 }));
      await elapse(fixture, 3000);

      expect([textOf(fixture, 'type-tag'), textOf(fixture, 'question-progress')]).toEqual(['MCQ', 'Question 2 / 3']);
      expect(textsOf(fixture, 'progress-dot')).toHaveLength(3);
      expect([textOf(fixture, 'chrono-label'), textOf(fixture, 'chrono'), textOf(fixture, 'chrono-limit')]).toEqual(['Temps restant pour voter', '25s', '/ 25s']);
      expect(schedule).not.toHaveBeenCalled();
    });

    it('count down from the time limit once the choices are shown (CA-11, CA-54)', async () => {
      const fixture = render();
      await receive(fixture, questionTitle({ time_limit: 25 }), questionChoices({ time_limit: 25 }));

      await elapse(fixture, 1000);

      expect(textOf(fixture, 'chrono')).toBe('24s');
    });

    it('freeze the gauge at zero when the hub says that the time is over (CA-15)', async () => {
      const fixture = render();

      await receive(fixture, questionTitle(), questionChoices(), { type: 'timer_end' });

      expect(textOf(fixture, 'chrono')).toBe('0s');
    });

    it('mark a corrected MCQ question, and freeze the gauge on its last time under "VOTE CLÔTURÉ" (CA-52, CA-56)', async () => {
      const fixture = render();
      await receive(fixture, questionTitle({ time_limit: 30 }), questionChoices({ time_limit: 30 }));
      await elapse(fixture, 12_000);

      await receive(fixture, questionResultSummary());

      expect(textOf(fixture, 'corrected-tag')).toBe('Corrigée');
      expect(element(fixture).querySelector('app-pilot-header')?.getAttribute('data-corrected')).toBe('true');
      expect([textOf(fixture, 'chrono-label'), textOf(fixture, 'chrono')]).toEqual(['Chrono VOTE CLÔTURÉ', '18s']);
    });

    it('show a SPEED question with its type and a gauge that counts down at once (CA-23, CA-51, CA-54)', async () => {
      const fixture = render();

      await receive(fixture, questionOpen({ question_index: 2, time_limit: 20 }));

      expect([textOf(fixture, 'type-tag'), textOf(fixture, 'question-progress')]).toEqual(['SPEED', 'Question 3 / 3']);
      expect([textOf(fixture, 'chrono-label'), textOf(fixture, 'chrono')]).toEqual(['Temps restant avant fin de question', '20s']);
    });

    it('freeze the gauge on the time left at the buzz, whatever the clock says (CA-26, CA-56)', async () => {
      const fixture = render();
      await receive(fixture, questionOpen({ time_limit: 20 }));
      await elapse(fixture, 1000);

      await receive(fixture, buzzLocked());
      await elapse(fixture, 8000);

      expect([textOf(fixture, 'chrono-label'), textOf(fixture, 'chrono')]).toEqual(['Chrono GELÉ AU BUZZ', '19s']);
    });

    it('start the gauge again from the time left that the hub gives, over the same time limit (CA-30)', async () => {
      const fixture = render();
      await receive(fixture, questionOpen({ time_limit: 20 }), buzzLocked());

      await receive(fixture, buzzUnlocked({ remaining_seconds: 14 }));
      expect([textOf(fixture, 'chrono'), textOf(fixture, 'chrono-limit')]).toEqual(['14s', '/ 20s']);
      await elapse(fixture, 1000);

      expect(textOf(fixture, 'chrono')).toBe('13s');
    });

    it('freeze the gauge at zero when the time is over with nobody buzzing (CA-25)', async () => {
      const fixture = render();

      await receive(fixture, questionOpen(), { type: 'timer_end' });

      expect(textOf(fixture, 'chrono')).toBe('0s');
    });

    it('mark a closed SPEED question, and keep the time left at the buzz under "QUESTION CLOSE" (CA-52, CA-56)', async () => {
      const fixture = render();
      await receive(fixture, questionOpen({ time_limit: 20 }));
      await elapse(fixture, 4000);

      await receive(fixture, buzzLocked(), speedResultSummary());

      expect(textOf(fixture, 'corrected-tag')).toBe('Corrigée');
      expect([textOf(fixture, 'chrono-label'), textOf(fixture, 'chrono')]).toEqual(['Chrono QUESTION CLOSE', '16s']);
    });
  });

  describe('the theme and the points of the question in the header (CA-53)', () => {
    const receive = async (fixture: ComponentFixture<Play>, ...messages: Record<string, unknown>[]) => {
      messages.forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
    };
    const headerOf = (fixture: ComponentFixture<Play>) => [textsOf(fixture, 'theme-tag'), textsOf(fixture, 'points')];

    it.each([
      ['an MCQ question', questionTitle({ question_index: 1 })],
      ['a SPEED question', questionOpen({ question_index: 1 })],
    ])('reads %s at the index of the quiz, then its theme, and shows the theme and the points', async (_question, opening) => {
      const fixture = render(undefined, of(detail('Paris', { points: 12, theme_id: 'theme-7' })));

      await receive(fixture, opening);

      expect(getQuestion).toHaveBeenCalledExactlyOnceWith('question-2');
      expect(getTheme).toHaveBeenCalledExactlyOnceWith('theme-7');
      expect(headerOf(fixture)).toEqual([['Géographie'], ['+12']]);
    });

    it('reads them once per question, not again when the choices come, a player answers, or the question is corrected', async () => {
      const fixture = render();

      await receive(fixture, questionTitle(), questionChoices(), playerAnswered(), questionResultSummary());

      expect(getQuestion).toHaveBeenCalledTimes(1);
      expect(getTheme).toHaveBeenCalledTimes(1);
      expect(headerOf(fixture)).toEqual([['Géographie'], ['+10']]);
    });

    it.each([
      ['is being read', NEVER],
      ['cannot be read', throwError(() => new Error('boom'))],
    ])('shows neither the theme nor the points while the question %s, and the question stays playable', async (_situation, question) => {
      const fixture = render(undefined, question);

      await receive(fixture, questionTitle());

      expect(getTheme).not.toHaveBeenCalled();
      expect(headerOf(fixture)).toEqual([[], []]);
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="show-choices"]')?.disabled).toBe(false);
    });

    it.each([
      ['is being read', NEVER],
      ['cannot be read', throwError(() => new Error('boom'))],
    ])('shows the points without the theme while the theme %s', async (_situation, theme) => {
      const fixture = render(undefined, undefined, theme);

      await receive(fixture, questionTitle());

      expect(headerOf(fixture)).toEqual([[], ['+10']]);
    });

    it('shows neither theme nor points while the total of the quiz, and so the question, is unknown', async () => {
      const fixture = render(NEVER);

      await receive(fixture, questionTitle());

      expect(getQuestion).not.toHaveBeenCalled();
      expect(headerOf(fixture)).toEqual([[], []]);
    });

    it('never shows the theme or the points of the previous question while those of the new one are read', async () => {
      const next = new Subject<ReturnType<typeof detail>>();
      const fixture = render();
      getQuestion.mockReturnValueOnce(of(detail('Paris', { points: 10 }))).mockReturnValueOnce(next);
      await receive(fixture, questionTitle({ question_index: 0 }), questionChoices(), questionResultSummary());
      await click(fixture, 'next-question');

      await receive(fixture, questionTitle({ question_index: 1 }));

      expect(headerOf(fixture)).toEqual([[], []]);
      getTheme.mockReturnValueOnce(of({ name: 'Histoire' }));
      next.next(detail('Rome', { points: 30, theme_id: 'theme-2' }));
      await fixture.whenStable();
      expect(headerOf(fixture)).toEqual([['Histoire'], ['+30']]);
    });

    it('keeps the theme and the points of the current question when those of an earlier one arrive late', async () => {
      const late = new Subject<ReturnType<typeof detail>>();
      const fixture = render();
      getQuestion.mockReturnValueOnce(late).mockReturnValueOnce(of(detail('Rome', { points: 30 })));
      await receive(fixture, questionOpen({ question_index: 0 }), speedResultSummary());
      await click(fixture, 'next-question');
      await receive(fixture, questionOpen({ question_index: 1 }));

      late.next(detail('Paris', { points: 10 }));
      await fixture.whenStable();

      expect(headerOf(fixture)).toEqual([['Géographie'], ['+30']]);
    });
  });

  describe('the scene of an MCQ question (CA-61, CA-62, CA-75)', () => {
    const receive = async (fixture: ComponentFixture<Play>, ...messages: Record<string, unknown>[]) => {
      messages.forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
    };
    const textOf = (fixture: ComponentFixture<Play>, testId: string) =>
      element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.replace(/\s+/g, ' ').trim();
    // Tom a juste (12 points, ceux de la question), Léa faux.
    const correction = questionResultSummary({
      correct_answer: 'C',
      results: [
        { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 0 },
        { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 5000, correct: true, points_earned: 12, cumulative_score: 12 },
      ],
    });

    it('details the points given with the points of the question, once they are read (CA-53, CA-75)', async () => {
      const fixture = render(undefined, of(detail('Rome', { points: 12 })));

      await receive(fixture, questionTitle(), questionChoices(), correction);

      expect(textOf(fixture, 'stats-line')).toContain('+12 pts distribués (1 × 12)');
    });

    const inFooter = (fixture: ComponentFixture<Play>, testId: string) => element(fixture).querySelector(`[data-testid="pilot-footer"] [data-testid="${testId}"]`) !== null;

    it('puts "Abandonner la partie" in the footer of the actions from the title of an MCQ question (CA-61)', async () => {
      const fixture = render();

      await receive(fixture, questionTitle());

      expect(inFooter(fixture, 'abandon-game')).toBe(true);
      expect(element(fixture).querySelectorAll('[data-testid="abandon-game"]')).toHaveLength(1);
    });

    it('puts "Afficher le classement", with its icon, in the footer of the actions once the MCQ question is corrected (CA-35, CA-61)', async () => {
      const fixture = render();

      await receive(fixture, questionTitle(), questionChoices(), correction);

      expect(inFooter(fixture, 'show-ranking')).toBe(true);
      expect(inFooter(fixture, 'abandon-game')).toBe(true);
      expect(element(fixture).querySelector('[data-testid="show-ranking"] svg')).not.toBeNull();
    });

    it.each([
      { moment: 'while a SPEED question is open', messages: [questionOpen()], ranking: false },
      { moment: 'once a buzzer holds a SPEED question', messages: [questionOpen(), buzzLocked()], ranking: false },
      { moment: 'once a SPEED question is closed', messages: [questionOpen(), buzzLocked(), speedResultSummary()], ranking: true },
    ])('puts "Abandonner la partie", and "Afficher le classement" once allowed, in the footer of the actions $moment (CA-35, CA-69)', async ({ messages, ranking }) => {
      const fixture = render();

      await receive(fixture, ...messages);

      expect(inFooter(fixture, 'abandon-game')).toBe(true);
      expect(element(fixture).querySelectorAll('[data-testid="abandon-game"]')).toHaveLength(1);
      expect(inFooter(fixture, 'show-ranking')).toBe(ranking);
    });

    it('puts "Question suivante" in the footer of the actions once a SPEED question is closed (CA-34, CA-69)', async () => {
      const fixture = render();

      await receive(fixture, questionOpen(), buzzLocked(), speedResultSummary());

      expect(inFooter(fixture, 'next-question')).toBe(true);
    });

    it('leaves the buttons where they were between two questions: no footer (CA-69)', async () => {
      const fixture = render();

      await receive(fixture, questionOpen(), buzzLocked(), speedResultSummary());
      await click(fixture, 'next-question');

      expect(element(fixture).querySelector('[data-testid="pilot-footer"]')).toBeNull();
      expect(element(fixture).querySelector('.stage > [data-testid="abandon-game"]')).not.toBeNull();
    });

    // La question 1 de 3 (indice 0), la question 3 de 3 (indice 2, la dernière) ; « — » : le total du quiz est inconnu.
    it.each([
      { moment: 'the first question of three', quiz: undefined, index: 0, summary: '1 gagnant · +12 pts distribués · Prêt à enchaîner sur la question 2' },
      { moment: 'the last question of the quiz', quiz: undefined, index: 2, summary: '1 gagnant · +12 pts distribués' },
      { moment: 'a question of a quiz whose total is unknown', quiz: throwError(() => new HttpErrorResponse({ status: 500 })), index: 0, summary: '1 gagnant · +12 pts distribués' },
    ])('once $moment is corrected, says "$summary" on the left of the footer (CA-61, decision #260)', async ({ quiz, index, summary }) => {
      const fixture = render(quiz);

      await receive(fixture, questionTitle({ question_index: index }), questionChoices({ question_index: index }), correction);

      expect(textOf(fixture, 'footer-summary')).toBe(summary);
    });

    it('gives no detail of the points given when the points of the question are unknown (CA-75)', async () => {
      const fixture = render(undefined, throwError(() => new HttpErrorResponse({ status: 500 })));

      await receive(fixture, questionTitle(), questionChoices(), correction);

      expect(textOf(fixture, 'stats-line')).toContain('+12 pts distribués · ');
      expect(textOf(fixture, 'stats-line')).not.toContain('×');
    });
  });

  describe('the ambient background of the piloting (CA-62)', () => {
    it.each([
      { moment: 'before the first question', messages: [], ambient: null },
      { moment: 'at the title of an MCQ question', messages: [questionTitle()], ambient: 'mcq' },
      { moment: 'during the vote of an MCQ question', messages: [questionTitle(), questionChoices()], ambient: 'mcq' },
      { moment: 'once an MCQ question is corrected', messages: [questionTitle(), questionChoices(), questionResultSummary()], ambient: 'corrected' },
      { moment: 'while a SPEED question is open', messages: [questionOpen()], ambient: 'speed' },
      { moment: 'once a buzzer holds a SPEED question', messages: [questionOpen(), buzzLocked()], ambient: 'buzzed' },
      { moment: 'once a SPEED question is closed', messages: [questionOpen(), buzzLocked(), speedResultSummary()], ambient: 'corrected' },
    ])('follows the question $moment: $ambient', async ({ messages, ambient }) => {
      const fixture = render();

      messages.forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();

      expect(element(fixture).getAttribute('data-ambient')).toBe(ambient);
    });

    // Design system § 4 : « SPEED après buzz : 1er gradient avec couleur du buzzeur » (écart 5 de #275, CA-70) ; Tom (2) buzze.
    it.each([
      { moment: 'while a SPEED question is open', messages: [questionOpen()], buzzer: null },
      { moment: 'once Tom holds a SPEED question', messages: [questionOpen(), buzzLocked()], buzzer: '2' },
      { moment: 'once a SPEED question is closed', messages: [questionOpen(), buzzLocked(), speedResultSummary()], buzzer: null },
    ])('colors the ambient background with the buzzer of the player who holds the question, $moment: $buzzer', async ({ messages, buzzer }) => {
      const fixture = render();

      messages.forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();

      expect(element(fixture).getAttribute('data-buzzer')).toBe(buzzer);
    });

    it('goes back to no ambient background in OPEN after a question, waiting for the next one', async () => {
      const fixture = render();
      [questionTitle(), questionChoices(), questionResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();

      await click(fixture, 'next-question');

      expect(element(fixture).getAttribute('data-ambient')).toBeNull();
    });
  });

  describe('the wait for the hub, after a click (CA-10)', () => {
    it('ends when the hub answers, which always changes the status: the button of the next state is not stuck', async () => {
      const fixture = render();
      [questionTitle(), questionChoices(), { type: 'all_answered' }].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
      await click(fixture, 'correct');

      incoming.next(JSON.stringify(questionResultSummary()));
      await fixture.whenStable();

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="next-question"]')?.disabled).toBe(false);
    });
  });

  describe('when the hub refuses a command (CA-17, decision #139)', () => {
    const askForCorrection = async (fixture: ComponentFixture<Play>) => {
      [questionTitle(), questionChoices(), { type: 'all_answered' }].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
      await click(fixture, 'correct');
    };

    it('tells the master that players have not answered yet, and lets him click "Corriger" again', async () => {
      const fixture = render();
      await askForCorrection(fixture);

      incoming.next(JSON.stringify({ type: 'error', code: 'ANSWERS_PENDING', message: 'Some players have not answered yet.' }));
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([
        { message: 'Des joueurs n\'ont pas encore répondu', type: 'error', duration: 4000 },
      ]);
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="correct"]')?.disabled).toBe(false);
    });

    it.each([
      ['INVALID_STATE', 'Cette action n\'est pas possible dans l\'état actuel de la partie'],
      ['NO_MORE_QUESTIONS', 'Le hub a refusé la commande'],
      ['INTERNAL_ERROR', 'Le hub a refusé la commande'],
    ])('tells the master about %s with the toast "%s"', async (code, message) => {
      const fixture = render();
      await askForCorrection(fixture);

      incoming.next(JSON.stringify({ type: 'error', code, message: 'hub text, not shown' }));
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([{ message, type: 'error', duration: 4000 }]);
    });
  });

  describe('the intermediate ranking (US-ANG-008 CA-3, CA-35 to CA-40)', () => {
    const rankingButton = (fixture: ComponentFixture<Play>) => element(fixture).querySelector<HTMLButtonElement>('[data-testid="show-ranking"]');
    const overlay = (fixture: ComponentFixture<Play>) => element(fixture).querySelector('app-ranking');
    const receive = async (fixture: ComponentFixture<Play>, ...messages: Record<string, unknown>[]) => {
      messages.forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
    };
    const closedMcq = [questionTitle(), questionChoices(), questionResultSummary()];
    const closedSpeed = [questionOpen(), buzzLocked(), speedResultSummary()];

    describe('the button (CA-35)', () => {
      it('is absent before the first question: nobody has scored yet', async () => {
        const fixture = render();
        await fixture.whenStable();

        expect(rankingButton(fixture)).toBeNull();
      });

      it.each([
        ['an MCQ question is closed', closedMcq],
        ['a SPEED question is closed', closedSpeed],
      ])('is shown when %s', async (_name, messages) => {
        const fixture = render();

        await receive(fixture, ...messages);

        expect(rankingButton(fixture)?.textContent?.trim()).toBe('Classement aux buzzers');
      });

      it('is shown between two questions, once a question has been played', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq);

        await click(fixture, 'next-question');

        expect(element(fixture).querySelector('[data-testid="trigger-title"]')).not.toBeNull();
        expect(rankingButton(fixture)).not.toBeNull();
      });

      it.each([
        ['the title is shown', [questionTitle()]],
        ['the choices are shown', [questionTitle(), questionChoices()]],
        ['a SPEED question is open', [questionOpen()]],
        ['a buzzer holds a SPEED question', [questionOpen(), buzzLocked()]],
      ])('is absent while a question is running: %s (the buzzers keep their playing screen)', async (_name, messages) => {
        const fixture = render();

        await receive(fixture, ...messages);

        expect(rankingButton(fixture)).toBeNull();
      });
    });

    describe('the click (CA-36)', () => {
      it('asks the hub for the ranking, once per click', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq);

        await click(fixture, 'show-ranking');
        await click(fixture, 'show-ranking');

        expect(send.mock.calls).toEqual([[{ type: 'trigger_intermediate_ranking' }], [{ type: 'trigger_intermediate_ranking' }]]);
      });

      it('never disables the button: the message has no side effect', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq);

        await click(fixture, 'show-ranking');

        expect(rankingButton(fixture)?.disabled).toBe(false);
      });

      it('does not make the master wait: "Question suivante" stays enabled', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq);

        await click(fixture, 'show-ranking');

        expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="next-question"]')?.disabled).toBe(false);
      });
    });

    // Le plein écran est retiré : le classement de droite est mis à jour et clignote, rien ne s'ouvre (CA-85, décision #312).
    describe('the ranking broadcast to the buzzers (CA-85)', () => {
      it('opens nothing: no dialog, the ranking of the right column flashes and the piloting stays', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq);

        await receive(fixture, intermediateRanking());

        expect(element(fixture).querySelector('[role="dialog"]')).toBeNull();
        expect(element(fixture).querySelector('app-ranking-panel')?.getAttribute('data-flash')).toBe('odd');
        expect(TestBed.inject(GameStateService).status()).toBe('QUESTION_CLOSED');
        expect(rankingButton(fixture)).not.toBeNull();
      });
    });

    describe('the overlay (CA-3, CA-37, CA-39)', () => {
      it('is not there until the hub sends the ranking', async () => {
        const fixture = render();

        await receive(fixture, ...closedMcq);

        expect(overlay(fixture)).toBeNull();
      });

      it('shows the ranking of the hub on top of the screen, which stays in its state', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq);

        await receive(fixture, intermediateRanking());

        expect(textsOf(fixture, 'ranking-name')).toEqual(['Tom', 'Léa', 'Max']);
        expect(TestBed.inject(GameStateService).status()).toBe('QUESTION_CLOSED');
        expect(rankingButton(fixture)).not.toBeNull();
      });

      it('names the quiz and its progress, from the quiz read at the start of the game (#278)', async () => {
        const fixture = render();

        await receive(fixture, ...closedMcq, intermediateRanking());

        expect(textsOf(fixture, 'ranking-quiz')).toEqual(['Géographie']);
        expect(textsOf(fixture, 'ranking-played')).toEqual(['Après 1 question sur 3']);
      });

      it('goes away when the master closes it', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq, intermediateRanking());

        await click(fixture, 'close');

        expect(overlay(fixture)).toBeNull();
      });

      it('stays open when the master goes on to the next question: only he closes it', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq, intermediateRanking());

        await click(fixture, 'next-question');

        expect(overlay(fixture)).not.toBeNull();
      });
    });

    describe('when the hub refuses it (CA-40)', () => {
      it('tells the master that the ranking is not available in this state', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq);
        await click(fixture, 'show-ranking');

        await receive(fixture, { type: 'error', code: 'INVALID_STATE', message: 'hub text, not shown' });

        expect(TestBed.inject(ToastService).notifications()).toEqual([{ message: 'Classement indisponible dans cet état', type: 'error', duration: 4000 }]);
        expect(overlay(fixture)).toBeNull();
      });

      it('keeps the general text for a refusal that answers another command', async () => {
        const fixture = render();
        await receive(fixture, ...closedMcq);
        await click(fixture, 'show-ranking');
        await click(fixture, 'next-question');

        await receive(fixture, { type: 'error', code: 'INVALID_STATE', message: 'hub text, not shown' });

        expect(TestBed.inject(ToastService).notifications()).toEqual([
          { message: 'Cette action n\'est pas possible dans l\'état actuel de la partie', type: 'error', duration: 4000 },
        ]);
      });
    });
  });

  describe('at the end of the game (CA-6, CA-22)', () => {
    it('goes to the final results as soon as the hub announces game_completed', async () => {
      configure();
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/pilot/play');
      [questionTitle(), questionChoices(), questionResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      harness.detectChanges();
      expect(TestBed.inject(Router).url).toBe('/pilot/play');

      incoming.next(JSON.stringify(gameCompleted()));
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/pilot/results');
    });
  });

  describe('the abandon button (decision #137)', () => {
    const abandonButton = (fixture: ComponentFixture<Play>) =>
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="abandon-game"]');

    it.each([
      ['OPEN', []],
      ['QUESTION_TITLE', [questionTitle()]],
      ['QUESTION_OPEN', [questionTitle(), questionChoices()]],
      ['QUESTION_CLOSED', [questionTitle(), questionChoices(), questionResultSummary()]],
    ])('is shown in the status %s, with the label "Abandonner la partie"', async (_status, messages) => {
      const fixture = render();
      messages.forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();

      expect(abandonButton(fixture)?.textContent?.trim()).toBe('Abandonner la partie');
    });

    it('asks for a confirmation, in a destructive dialog fitted to a game in progress, at the click', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'abandon-game');

      expect(ask).toHaveBeenCalledExactlyOnceWith({
        title: 'Abandonner la partie en cours ?',
        message: 'La partie et ses scores seront supprimés.',
        confirmLabel: 'Abandonner',
        cancelLabel: 'Poursuivre la partie',
        variant: 'destructive',
      });
    });

    it('asks the hub to delete the game, whose id the game state gives, once confirmed', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'abandon-game');

      expect(remove).toHaveBeenCalledExactlyOnceWith('game-1');
    });

    it('forgets the game once the hub has deleted it', async () => {
      const fixture = render();
      remove.mockResolvedValue(undefined);
      await fixture.whenStable();

      await click(fixture, 'abandon-game');

      expect(TestBed.inject(GameStateService).state()).toMatchObject({ gameId: null, status: null, participants: [] });
    });

    it('tells the maître de jeu that the game is cancelled', async () => {
      const fixture = render();
      remove.mockResolvedValue(undefined);
      await fixture.whenStable();

      await click(fixture, 'abandon-game');

      expect(TestBed.inject(ToastService).notifications())
        .toEqual([{ message: 'Partie annulée', type: 'success', duration: 4000 }]);
    });

    it('goes back to the dashboard once the game is cancelled (decision #146)', async () => {
      const fixture = render();
      remove.mockResolvedValue(undefined);
      await fixture.whenStable();

      await click(fixture, 'abandon-game');

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('disables the button between the click and the end of the call, so that a second click deletes nothing twice', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'abandon-game');
      await click(fixture, 'abandon-game');

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="abandon-game"]')?.disabled).toBe(true);
      expect(ask).toHaveBeenCalledTimes(1);
      expect(remove).toHaveBeenCalledTimes(1);
    });

    it('enables the button again when the maître de jeu does not confirm', async () => {
      const fixture = render();
      ask.mockResolvedValue(false);
      await fixture.whenStable();

      await click(fixture, 'abandon-game');

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="abandon-game"]')?.disabled).toBe(false);
    });

    it('enables the button again when the delete fails, the game staying as it was', async () => {
      const fixture = render();
      remove.mockRejectedValue(new HttpErrorResponse({ status: 503 }));
      await fixture.whenStable();

      await click(fixture, 'abandon-game');

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="abandon-game"]')?.disabled).toBe(false);
    });

    it('changes nothing when the maître de jeu does not confirm: no call, no toast, no navigation, the game as it was', async () => {
      const fixture = render();
      ask.mockResolvedValue(false);
      await fixture.whenStable();

      await click(fixture, 'abandon-game');

      expect(remove).not.toHaveBeenCalled();
      expect(TestBed.inject(GameStateService).state()).toMatchObject({ gameId: 'game-1', status: 'OPEN' });
      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it.each([
      ['a network failure', new HttpErrorResponse({ status: 0 })],
      ['a 5xx', new HttpErrorResponse({ status: 500 })],
      ['a 404 NOT_FOUND, which no criterion covers (decision #165)', new HttpErrorResponse({ status: 404, error: { status: 404, error: 'NOT_FOUND' } })],
    ])('tells the maître de jeu that the game could not be cancelled, keeps the game and stays on the play page after %s', async (_label, failure) => {
      configure();
      remove.mockRejectedValue(failure);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/pilot/play');
      harness.detectChanges();

      harness.fixture.nativeElement.querySelector('[data-testid="abandon-game"]').click();
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/pilot/play');
      expect(TestBed.inject(GameStateService).state()).toMatchObject({ gameId: 'game-1', status: 'OPEN' });
      expect(TestBed.inject(ToastService).notifications())
        .toEqual([{ message: 'La partie n\'a pas pu être annulée', type: 'error', duration: 4000 }]);
    });

    describe('in the middle of a question', () => {
      // Le composant est monté par le routeur : c'est la navigation qui le détruit, comme en jeu.
      const abandonDuringTheQuestion = async () => {
        configure();
        remove.mockResolvedValue(undefined);
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/pilot/play');
        [questionTitle(), questionChoices()].forEach(message => incoming.next(JSON.stringify(message)));
        harness.detectChanges();
        const page = harness.fixture.nativeElement as HTMLElement;
        const chrono = () => page.querySelector('[data-testid="chrono"]');
        expect(chrono()).not.toBeNull();
        expect(schedule).toHaveBeenCalledTimes(1);
        page.querySelector<HTMLButtonElement>('[data-testid="abandon-game"]')?.click();
        await harness.fixture.whenStable();
        return { page, chrono, tick: schedule.mock.calls[0][0] };
      };

      it('leaves the play page, and the chrono with it', async () => {
        const { chrono } = await abandonDuringTheQuestion();

        expect(TestBed.inject(Router).url).toBe('/dashboard');
        expect(chrono()).toBeNull();
      });

      it('leaves no chrono waiting: the tick already scheduled arms nothing more', async () => {
        const { tick } = await abandonDuringTheQuestion();

        // Le toast « Partie annulée » arme aussi une minuterie : seul compte ce que le tick du chrono ajoute.
        const armed = schedule.mock.calls.length;
        tick();

        expect(schedule).toHaveBeenCalledTimes(armed);
      });

      it('leaves no message of the hub handled by the play page: a late error shows no toast, and nothing is sent', async () => {
        await abandonDuringTheQuestion();

        incoming.next(JSON.stringify({ type: 'error', code: 'ANSWERS_PENDING', message: 'late' }));

        expect(TestBed.inject(ToastService).notifications().map(toast => toast.message)).toEqual(['Partie annulée']);
        expect(send).not.toHaveBeenCalled();
      });
    });

    it('is shown on a game still PENDING too, where it is the only button: the page offers no other way out (decision #163)', async () => {
      const fixture = render();
      TestBed.inject(GameStateService).initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }] });
      await fixture.whenStable();

      // Le panneau de sons (US-ANG-005 CA-11 à CA-19) et le bouton « Déplacer » de la table (US-ANG-008 CA-81, possible dans tous les états)
      // sont toujours là : « seul bouton » vaut pour les boutons de partie.
      expect(element(fixture).querySelectorAll('button:not(app-sound-panel button, app-pilot-table button)')).toHaveLength(1);
      expect(abandonButton(fixture)).not.toBeNull();
    });

    it('does nothing when the game state knows no game id, as the lobby does', async () => {
      const fixture = render();
      TestBed.inject(GameStateService).state.update(state => ({ ...state, gameId: null }));
      await fixture.whenStable();

      await click(fixture, 'abandon-game');

      expect(ask).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="abandon-game"]')?.disabled).toBe(false);
    });
  });
});
