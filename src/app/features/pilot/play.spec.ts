import { Component, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { importProvidersFrom } from '@angular/core';
import { Armchair, ArrowLeft, ArrowRight, BarChart3, Check, CheckCircle, CheckCircle2, CircleDot, Drum, Hourglass, List, Lock, LucideAngularModule, Pause, ShieldCheck, Timer, TimerOff, Trophy, GripVertical, Image, Move, Music, Users, Volume2, WifiOff, X, Zap } from 'lucide-angular';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { MONOTONIC_CLOCK } from '../../core/clock/monotonic-clock';
import { GameStateService } from '../../core/game-state/game-state.service';
import { buzzLocked, buzzUnlocked, gameCompleted, intermediateRanking, playerAnswered, questionChoices, questionMedia, questionOpen, questionResultSummary, questionTitle, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
import { TIMER } from '../../core/timer/timer';
import { ToastService } from '../../core/toast/toast.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { GameService } from '../../core/games/game.service';
import { QuestionContent, QuestionService } from '../../core/questions/question.service';
import { QuizService } from '../../core/quizzes/quiz.service';
import { SoundService } from '../../core/sounds/sound.service';
import { ThemeService } from '../../core/themes/theme.service';
import { Play } from './play';

@Component({ template: '' })
class AnotherPage {}

// Une question lue du hub (`GET /api/v1/questions/:id`), telle que `QuestionService.getById` la donne : sa réponse, ses points, son thème.
const detail = (correct_answer: string, changes: { points?: number; theme_id?: string } = {}) => ({ correct_answer, points: 10, theme_id: 'theme-1', ...changes });

// La question à venir, telle que `QuestionService.read` la donne : seuls ses médias comptent ici (CA-86).
const content = (media: Partial<Pick<QuestionContent, 'imagePath' | 'audioPath'>> = {}): QuestionContent => ({
  type: 'SPEED', themeId: 'theme-1', title: 'Quel océan est le plus grand ?', correctAnswer: 'Le Pacifique', level: 1, timeLimit: 30, points: 10,
  imagePath: null, audioPath: null, ...media,
});

describe('Play', () => {
  let incoming: Subject<string>;
  let send: ReturnType<typeof vi.fn>;
  let connected: WritableSignal<boolean>;
  let getById: ReturnType<typeof vi.fn<QuizService['getById']>>;
  let getQuestion: ReturnType<typeof vi.fn<QuestionService['getById']>>;
  let readQuestion: ReturnType<typeof vi.fn<QuestionService['read']>>;
  let getTheme: ReturnType<typeof vi.fn<ThemeService['getById']>>;
  let remove: ReturnType<typeof vi.fn<GameService['delete']>>;
  let ask: ReturnType<typeof vi.fn<ConfirmationService['ask']>>;
  let schedule: ReturnType<typeof vi.fn<(callback: () => void, delay: number) => () => void>>;
  let nowMs: number;

  // Une partie démarrée de deux participants, comme le lobby la laisse : `OPEN`, aucune question encore posée.
  const configure = (
    quiz: ReturnType<QuizService['getById']> = of({ name: 'Géographie', question_ids: ['question-1', 'question-2', 'question-3'] }),
    question: ReturnType<QuestionService['getById']> = of(detail('Le Pacifique')),
    theme: ReturnType<ThemeService['getById']> = of({ name: 'Géographie' }),
  ) => {
    incoming = new Subject<string>();
    send = vi.fn(() => true);
    connected = signal(true);
    schedule = vi.fn(() => () => undefined);
    nowMs = 0;
    getById = vi.fn<QuizService['getById']>(() => quiz);
    getQuestion = vi.fn<QuestionService['getById']>(() => question);
    readQuestion = vi.fn<QuestionService['read']>(() => of(content()));
    getTheme = vi.fn<ThemeService['getById']>(() => theme);
    remove = vi.fn<GameService['delete']>(() => new Promise<never>(() => {}));
    ask = vi.fn<ConfirmationService['ask']>(() => Promise.resolve(true));
    TestBed.configureTestingModule({
      providers: [
        importProvidersFrom(LucideAngularModule.pick({ Armchair, ArrowLeft, ArrowRight, BarChart3, Check, CheckCircle, CheckCircle2, CircleDot, Drum, Hourglass, List, Lock, Pause, ShieldCheck, Timer, TimerOff, Trophy, GripVertical, Image, Move, Music, Users, Volume2, WifiOff, X, Zap })),
        provideRouter([{ path: 'pilot/play', component: Play }, { path: 'pilot/results', component: AnotherPage }, { path: 'dashboard', component: AnotherPage }]),
        { provide: GameService, useValue: { delete: remove } },
        { provide: ConfirmationService, useValue: { ask } },
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        { provide: WebSocketService, useValue: { send, isConnected: connected.asReadonly() } },
        { provide: QuizService, useValue: { getById } },
        { provide: QuestionService, useValue: { getById: getQuestion, read: readQuestion } },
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

      expect(soundButtons(fixture)).toEqual(['Attente', 'Suspense']);
    });

    it('keeps them while a question is played', async () => {
      const fixture = render();
      incoming.next(JSON.stringify(questionTitle()));
      await fixture.whenStable();

      expect(soundButtons(fixture)).toEqual(['Attente', 'Suspense']);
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

  describe('during a disconnection (decision #142 reopened)', () => {
    const triggerTitleButton = (fixture: ComponentFixture<Play>) => element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')!;
    const toNextQuestion = async (fixture: ComponentFixture<Play>) => {
      [questionTitle(), questionChoices(), questionResultSummary()].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
    };

    it('disables "Déclencher la question" and the announcement while the socket is not connected, and enables them back at the return', async () => {
      const fixture = render();
      await fixture.whenStable();

      connected.set(false);
      await fixture.whenStable();
      expect(triggerTitleButton(fixture).disabled).toBe(true);

      connected.set(true);
      await fixture.whenStable();
      expect(triggerTitleButton(fixture).disabled).toBe(false);
    });

    it('disables "Question suivante" and "Classement aux buzzers" while the socket is not connected', async () => {
      const fixture = render();
      await toNextQuestion(fixture);

      connected.set(false);
      await fixture.whenStable();

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="next-question"]')!.disabled).toBe(true);
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="show-ranking"]')!.disabled).toBe(true);
    });

    it('releases the wait of a command sent just before the cut: its answer is lost, no status change will come', async () => {
      const fixture = render();
      await fixture.whenStable();
      await click(fixture, 'trigger-title');
      expect(triggerTitleButton(fixture).disabled).toBe(true);

      connected.set(false);
      await fixture.whenStable();
      connected.set(true);
      await fixture.whenStable();

      expect(triggerTitleButton(fixture).disabled).toBe(false);
    });

    it('does not wait for an answer to a command that did not leave', async () => {
      const fixture = render();
      await fixture.whenStable();
      send.mockReturnValue(false);

      await click(fixture, 'trigger-title');

      expect(triggerTitleButton(fixture).disabled).toBe(false);
    });

    it('keeps the screen on the finished question when "Question suivante" did not leave', async () => {
      const fixture = render();
      await toNextQuestion(fixture);
      send.mockReturnValue(false);

      await click(fixture, 'next-question');

      expect(element(fixture).querySelector('[data-testid="trigger-title"]')).toBeNull();
      expect(element(fixture).querySelector('[data-testid="next-question"]')).not.toBeNull();
    });

    it('shows no toast for a command that did not leave: the disabled buttons say it', async () => {
      const fixture = render();
      await fixture.whenStable();
      send.mockReturnValue(false);

      await click(fixture, 'trigger-title');

      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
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

  describe('the image and the sound of the question to come (CA-86 to CA-88)', () => {
    const IMAGE = { imagePath: '/uploads/questions/q-image.jpg' };
    const SOUND = { audioPath: '/uploads/questions/q-audio.wav' };
    const REFUSED = { type: 'error', message: 'hub text, not shown' };
    const button = (fixture: ComponentFixture<Play>, media: 'image' | 'sound') =>
      element(fixture).querySelector<HTMLButtonElement>(`[data-testid="announce-${media}"]`);
    // Les médias de chaque question du quiz, par son id ; une question absente n'en a pas.
    const renderWith = async (media: Record<string, Partial<QuestionContent>>) => {
      const fixture = render();
      readQuestion.mockImplementation(id => of(content(media[id])));
      await fixture.whenStable();
      return fixture;
    };
    const receive = async (fixture: ComponentFixture<Play>, ...messages: Record<string, unknown>[]) => {
      messages.forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
    };

    it.each([
      ['its image', IMAGE, [true, false]],
      ['its sound', SOUND, [false, true]],
      ['both', { ...IMAGE, ...SOUND }, [true, true]],
      ['neither when it has none', {}, [false, false]],
    ])('offers before the first question %s (CA-86)', async (_name, media, expected) => {
      const fixture = await renderWith({ 'question-1': media });

      expect([button(fixture, 'image') !== null, button(fixture, 'sound') !== null]).toEqual(expected);
    });

    it('offers, between two questions, the media of the next question, not of the one just played (CA-86)', async () => {
      const fixture = await renderWith({ 'question-1': IMAGE, 'question-2': SOUND });
      await receive(fixture, questionTitle(), questionChoices(), questionResultSummary());
      await click(fixture, 'next-question');

      expect(button(fixture, 'image')).toBeNull();
      expect(button(fixture, 'sound')).not.toBeNull();
    });

    it.each([
      ['its title is shown', [questionTitle()]],
      ['it is corrected', [questionTitle(), questionChoices(), questionResultSummary()]],
    ])('offers nothing during a question, once %s: the hub only accepts it between two questions (CA-86)', async (_name, messages) => {
      const fixture = await renderWith({ 'question-1': IMAGE, 'question-2': IMAGE });

      await receive(fixture, ...messages);

      expect(button(fixture, 'image')).toBeNull();
    });

    // Lue pendant la question en cours, elle manquerait un média ajouté ou retiré entre-temps.
    it('reads the next question once it is the one to come, not during the question before it', async () => {
      const fixture = await renderWith({});
      await receive(fixture, questionTitle(), questionChoices(), questionResultSummary());
      expect(readQuestion.mock.calls).toEqual([['question-1']]);

      await click(fixture, 'next-question');

      expect(readQuestion.mock.calls).toEqual([['question-1'], ['question-2']]);
    });

    it('does not offer the media of a question already played while the next one is being read', async () => {
      const fixture = await renderWith({ 'question-1': IMAGE });
      await receive(fixture, questionTitle(), questionChoices(), questionResultSummary());
      readQuestion.mockReturnValue(NEVER);

      await click(fixture, 'next-question');

      expect(button(fixture, 'image')).toBeNull();
    });

    it('offers nothing after the last question of the quiz', async () => {
      const fixture = await renderWith({ 'question-3': IMAGE });
      await receive(fixture, questionTitle({ question_index: 2 }), questionChoices(), questionResultSummary());
      await click(fixture, 'next-question');

      expect(button(fixture, 'image')).toBeNull();
    });

    it('offers nothing, and keeps the game playable, when the question could not be read', async () => {
      const fixture = render();
      readQuestion.mockReturnValue(throwError(() => new Error('boom')));
      await fixture.whenStable();
      await click(fixture, 'trigger-title');

      expect(button(fixture, 'image')).toBeNull();
      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_title' });
    });

    it.each(['image', 'sound'] as const)('asks the hub to announce the %s at the click, and leaves the question ready to launch (CA-87)', async media => {
      const fixture = await renderWith({ 'question-1': { ...IMAGE, ...SOUND } });

      await click(fixture, `announce-${media}`);

      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_media', media });
      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')?.disabled).toBe(false);
    });

    it('says "Image envoyée" once the hub confirms, not at the click, and can send it again (CA-87)', async () => {
      const fixture = await renderWith({ 'question-1': IMAGE });
      await click(fixture, 'announce-image');
      expect(textsOf(fixture, 'announce-image')).toEqual(["Montrer l'image"]);

      await receive(fixture, questionMedia());
      expect(textsOf(fixture, 'announce-image')).toEqual(['Image envoyée']);

      await click(fixture, 'announce-image');
      expect(send).toHaveBeenCalledTimes(2);
    });

    it('waits with the launch of the question: once it is asked for, the hub would refuse the media', async () => {
      const fixture = await renderWith({ 'question-1': IMAGE });

      await click(fixture, 'trigger-title');

      expect(button(fixture, 'image')?.disabled).toBe(true);
    });

    it('tells the master when the question has lost its media since it was read (CA-88)', async () => {
      const fixture = await renderWith({ 'question-1': IMAGE });
      await click(fixture, 'announce-image');

      await receive(fixture, { ...REFUSED, code: 'MEDIA_NOT_FOUND' });

      expect(TestBed.inject(ToastService).notifications()).toEqual([
        { message: 'La question n\'a plus ce média', type: 'error', duration: 4000 },
      ]);
    });

    it('reads the question again on MEDIA_NOT_FOUND, so that the lost media is no longer offered and the other still is (CA-88)', async () => {
      const fixture = await renderWith({ 'question-1': { ...IMAGE, ...SOUND } });
      readQuestion.mockReturnValue(of(content(SOUND)));
      await click(fixture, 'announce-image');

      await receive(fixture, { ...REFUSED, code: 'MEDIA_NOT_FOUND' });

      expect(button(fixture, 'image')).toBeNull();
      expect(button(fixture, 'sound')).not.toBeNull();
    });

    it('reads the question only once on another refusal', async () => {
      const fixture = await renderWith({ 'question-1': IMAGE });

      await receive(fixture, { ...REFUSED, code: 'INVALID_STATE' });

      expect(readQuestion).toHaveBeenCalledTimes(1);
    });

    it('leaves the launch of the question waiting on MEDIA_NOT_FOUND: that refusal answers the media, not the launch (CA-88)', async () => {
      const fixture = await renderWith({ 'question-1': IMAGE });
      await click(fixture, 'announce-image');
      await click(fixture, 'trigger-title');

      await receive(fixture, { ...REFUSED, code: 'MEDIA_NOT_FOUND' });

      expect(element(fixture).querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')?.disabled).toBe(true);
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

    const inFooterSide = (fixture: ComponentFixture<Play>, side: 'left' | 'actions', testId: string) =>
      element(fixture).querySelector(`[data-testid="pilot-footer"] .footer-${side} [data-testid="${testId}"]`) !== null;

    it('puts "Abandonner la partie" on the left of the footer, not in its actions, from the title of an MCQ question (CA-61)', async () => {
      const fixture = render();

      await receive(fixture, questionTitle());

      expect(inFooterSide(fixture, 'left', 'abandon-game')).toBe(true);
      expect(inFooterSide(fixture, 'actions', 'abandon-game')).toBe(false);
      expect(element(fixture).querySelectorAll('[data-testid="abandon-game"]')).toHaveLength(1);
    });

    it('puts "Classement aux buzzers", with its icon, in the footer of the actions once the MCQ question is corrected (CA-35, CA-61)', async () => {
      const fixture = render();

      await receive(fixture, questionTitle(), questionChoices(), correction);

      expect(inFooterSide(fixture, 'actions', 'show-ranking')).toBe(true);
      expect(inFooterSide(fixture, 'left', 'show-ranking')).toBe(false);
      expect(inFooterSide(fixture, 'left', 'abandon-game')).toBe(true);
      expect(inFooterSide(fixture, 'actions', 'abandon-game')).toBe(false);
      expect(element(fixture).querySelector('[data-testid="show-ranking"] svg')).not.toBeNull();
    });

    it.each([
      { moment: 'while a SPEED question is open', messages: [questionOpen()], ranking: false },
      { moment: 'once a buzzer holds a SPEED question', messages: [questionOpen(), buzzLocked()], ranking: false },
      { moment: 'once a SPEED question is closed', messages: [questionOpen(), buzzLocked(), speedResultSummary()], ranking: true },
    ])('puts "Abandonner la partie" on the left of the footer, and "Classement aux buzzers" once allowed in its actions, $moment (CA-35, CA-69)', async ({ messages, ranking }) => {
      const fixture = render();

      await receive(fixture, ...messages);

      expect(inFooterSide(fixture, 'left', 'abandon-game')).toBe(true);
      expect(inFooterSide(fixture, 'actions', 'abandon-game')).toBe(false);
      expect(element(fixture).querySelectorAll('[data-testid="abandon-game"]')).toHaveLength(1);
      expect(inFooterSide(fixture, 'actions', 'show-ranking')).toBe(ranking);
      expect(inFooterSide(fixture, 'left', 'show-ranking')).toBe(false);
    });

    it('puts "Question suivante" in the footer of the actions once a SPEED question is closed (CA-34, CA-69)', async () => {
      const fixture = render();

      await receive(fixture, questionOpen(), buzzLocked(), speedResultSummary());

      expect(inFooterSide(fixture, 'actions', 'next-question')).toBe(true);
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
    ])('tells the master about %s with the toast "%s"', async (code, message) => {
      const fixture = render();
      await askForCorrection(fixture);

      incoming.next(JSON.stringify({ type: 'error', code, message: 'hub text, not shown' }));
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([{ message, type: 'error', duration: 4000 }]);
    });
  });

  describe('a game the hub put in error (US-ANG-008 CA-7, US-ANG-010 CA-24 to CA-26)', () => {
    const internalError = { type: 'error', code: 'INTERNAL_ERROR', message: 'hub text, not shown' };
    const banner = (fixture: ComponentFixture<Play>) => element(fixture).querySelector('[data-testid="game-in-error"]');
    const fail = async (fixture: ComponentFixture<Play>, ...before: Record<string, unknown>[]) => {
      [...before, internalError].forEach(message => incoming.next(JSON.stringify(message)));
      await fixture.whenStable();
    };

    it('shows no banner while the game goes on', async () => {
      const fixture = render();
      incoming.next(JSON.stringify(questionOpen()));
      await fixture.whenStable();

      expect(banner(fixture)).toBeNull();
    });

    it('blocks the page with a red banner that tells the master the game was interrupted (CA-24)', async () => {
      const fixture = render();

      await fail(fixture, questionOpen());

      expect(banner(fixture)?.getAttribute('role')).toBe('alert');
      expect(banner(fixture)?.textContent).toContain('La partie est en erreur serveur — le jeu a été interrompu');
    });

    it.each(['.stage', '.zones'])('leaves nothing to click under the banner: %s is inert (CA-26)', async selector => {
      const fixture = render();

      await fail(fixture, questionOpen());

      expect(element(fixture).querySelector(selector)?.hasAttribute('inert')).toBe(true);
    });

    it('leaves the page alone before the error: nothing is inert', async () => {
      const fixture = render();
      await fixture.whenStable();

      expect(element(fixture).querySelector('.stage')?.hasAttribute('inert')).toBe(false);
    });

    it('offers no retry and no partial results: the hub gives results for a completed game only (CA-25 rewritten)', async () => {
      const fixture = render();

      await fail(fixture, questionOpen());

      expect(Array.from(banner(fixture)?.querySelectorAll('button') ?? []).map(button => button.textContent?.trim())).toEqual(['Retour au tableau de bord']);
    });

    it('goes back to the dashboard from the banner', async () => {
      const fixture = render();
      await fail(fixture, questionOpen());

      await click(fixture, 'game-in-error-back');

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('moves the focus to the way out, which the keyboard user would otherwise lose with the inert page', async () => {
      const fixture = render();
      fixture.autoDetectChanges();
      document.body.appendChild(element(fixture));

      await fail(fixture, questionOpen());

      expect(document.activeElement).toBe(element(fixture).querySelector('[data-testid="game-in-error-back"]'));
      element(fixture).remove();
    });

    it('still tells the master with a toast when INTERNAL_ERROR does not put a game in error (a finished game)', async () => {
      const fixture = render();
      incoming.next(JSON.stringify(gameCompleted()));
      await fixture.whenStable();

      incoming.next(JSON.stringify(internalError));
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([{ message: 'Le hub a refusé la commande', type: 'error', duration: 4000 }]);
    });

    it('shows no refusal toast: the banner says it all', async () => {
      const fixture = render();

      await fail(fixture, questionOpen());

      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
    });
  });

  describe('the ranking sent to the buzzers (US-ANG-008 CA-35, CA-36, CA-40, CA-85)', () => {
    const rankingButton = (fixture: ComponentFixture<Play>) => element(fixture).querySelector<HTMLButtonElement>('[data-testid="show-ranking"]');
    const overlay = (fixture: ComponentFixture<Play>) => element(fixture).querySelector('[role="dialog"]');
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

  describe('a game the hub reports as abandoned (CA-91)', () => {
    const abandoned = (gameId = 'game-1') => incoming.next(JSON.stringify({ type: 'game_abandoned', game_id: gameId }));
    const notifications = () => TestBed.inject(ToastService).notifications();

    it('tells the maître de jeu that the game was abandoned', async () => {
      const fixture = render();
      await fixture.whenStable();

      abandoned();
      await fixture.whenStable();

      expect(notifications()).toEqual([{ message: 'La partie a été abandonnée', type: 'info', duration: 4000 }]);
    });

    it('goes back to the dashboard', async () => {
      const fixture = render();
      await fixture.whenStable();

      abandoned();
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('does nothing when the abandoned game is another one', async () => {
      const fixture = render();
      await fixture.whenStable();

      abandoned('game-2');
      await fixture.whenStable();

      expect([notifications(), TestBed.inject(Router).url]).toEqual([[], '/']);
    });

    it('leaves the toast of the abandon to the call while the maître de jeu deletes the game himself', async () => {
      const fixture = render();
      let deleted!: () => void;
      remove.mockReturnValue(new Promise<void>(resolve => (deleted = resolve)));
      await fixture.whenStable();
      await click(fixture, 'abandon-game');

      abandoned();
      deleted();
      await fixture.whenStable();

      expect(notifications()).toEqual([{ message: 'Partie annulée', type: 'success', duration: 4000 }]);
    });
  });

  describe('the announcement that follows the end of the own abandon (CA-91)', () => {
    it('says nothing more when the hub announces the game after the call is done: the game is already forgotten', async () => {
      const fixture = render();
      remove.mockResolvedValue(undefined);
      await fixture.whenStable();
      await click(fixture, 'abandon-game');

      incoming.next(JSON.stringify({ type: 'game_abandoned', game_id: 'game-1' }));
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([{ message: 'Partie annulée', type: 'success', duration: 4000 }]);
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
