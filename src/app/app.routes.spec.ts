import { TestBed } from '@angular/core/testing';
import { NavigationError, Router, provideRouter, withRouterConfig } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { ErrorService } from './core/error/error.service';
import { ConfirmationService } from './core/confirmation/confirmation.service';
import { AuthService } from './core/authentication/auth.service';
import { Eye, AppWindow, House, LucideAngularModule, MapPinOff, OctagonAlert, Play, Plus, RefreshCw, ServerCrash, ShieldX, WifiOff, X, Zap, List, Clock, Image, Music, FolderTree, LayoutDashboard, CircleHelp, BookOpen, Music2, Trophy, Lock, PlusCircle, Gamepad2, Timer, TimerOff, Pause, Check, CheckCircle, Hourglass, Users, ArrowRight, BarChart3, ChevronRight, DoorOpen, CircleX, Info, CheckCircle2, ShieldCheck, Armchair, CircleDot, Volume2, Drum, Move, GripVertical, Bluetooth, BluetoothOff, KeyRound, Wifi, SlidersHorizontal, Search, Pencil, Layers, FileText, SquareCheckBig, Radio, RotateCcw, UserRound } from 'lucide-angular';
import { ThemeService } from './core/themes/theme.service';
import { QuestionService } from './core/questions/question.service';
import { QuizService } from './core/quizzes/quiz.service';
import { SoundService } from './core/sounds/sound.service';
import { HealthService } from './core/health/health.service';
import { GameService } from './core/games/game.service';
import { GameStateService, GameStatus } from './core/game-state/game-state.service';
import { WebSocketService } from './core/websocket/websocket.service';
import { SERVER_ADDRESS } from './core/websocket/websocket.providers';
import { APP_VERSION } from './core/layout/app-version';
import { importProvidersFrom, signal } from '@angular/core';
import { Subject, of } from 'rxjs';
import { completedSync, fullSync, gameAt, gameCompleted, questionChoices, questionResultSummary, questionTitle } from './core/game-state/game-state.test-helpers';

describe('routes', () => {
  let sessionReady: boolean;
  let hubMessages: Subject<string>;
  let disconnected: ReturnType<typeof signal<boolean>>;
  let refreshHubVersion: ReturnType<typeof vi.fn>;
  let listedGames: { id: string; quizId: string; status: GameStatus; createdAt: string; participantCount: number }[];
  let readGame: (id: string) => Promise<unknown>;

  beforeEach(() => {
    refreshHubVersion = vi.fn();
    listedGames = [];
    readGame = () => new Promise(() => {});
    sessionReady = true;
    hubMessages = new Subject<string>();
    disconnected = signal(false);
    const fakeAuthService = { isReady: () => sessionReady };

    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        importProvidersFrom(LucideAngularModule.pick({ AppWindow, House, MapPinOff, OctagonAlert, Play, Plus, RefreshCw, ServerCrash, ShieldX, WifiOff, X, Zap, List, Clock, Image, Music, FolderTree, LayoutDashboard, CircleHelp, BookOpen, Music2, Trophy, Lock, PlusCircle, Gamepad2, Timer, TimerOff, Pause, Check, CheckCircle, Hourglass, Users, ArrowRight, BarChart3, ChevronRight, DoorOpen, CircleX, Info, CheckCircle2, ShieldCheck, Armchair, CircleDot, Volume2, Drum, Move, GripVertical, Bluetooth, BluetoothOff, KeyRound, Wifi, SlidersHorizontal, Search, Pencil, Layers, FileText, SquareCheckBig, Radio, RotateCcw, Eye, UserRound })),
        { provide: AuthService, useValue: fakeAuthService },
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: hubMessages, send: () => {} }) },
        {
          provide: WebSocketService,
          useValue: {
            isConnected: signal(true).asReadonly(),
            isReconnecting: signal(false).asReadonly(),
            isDisconnected: disconnected.asReadonly(),
          },
        },
        { provide: SERVER_ADDRESS, useValue: 'localhost:3000' },
        { provide: APP_VERSION, useValue: '0.1.0' },
        { provide: ThemeService, useValue: { list: () => of({ themes: [], total: 0 }), count: () => of(0) } },
        { provide: QuestionService, useValue: { count: () => of(0), list: () => of({ questions: [], total: 0 }), listForQuiz: () => of([]), read: () => of({ type: 'SPEED', themeId: '', title: 'Quel est le plus grand océan ?', correctAnswer: 'Le Pacifique', level: 2, timeLimit: 15, points: 30, imagePath: null, audioPath: null }) } },
        { provide: QuizService, useValue: { list: () => of([]), count: () => of(0), getAll: () => of({ data: [], page: 1, limit: 20, total: 0, total_pages: 0 }), getById: () => of({ name: 'Géographie', question_ids: [] }) } },
        { provide: SoundService, useValue: { getAll: () => of({ data: [], page: 1, limit: 20, total: 0, total_pages: 0 }) } },
        { provide: GameService, useValue: { create: () => new Promise(() => {}), getAll: () => of({ games: listedGames, page: 1, total: listedGames.length, totalPages: 1 }), getById: (id: string) => readGame(id), getResults: () => Promise.resolve({ ranking: [{ rank: 1, order: 1, name: 'Léa', score: 30, totalTimeMs: 6000 }], questions: [] }) } },
        { provide: HealthService, useValue: { hubVersion: signal<string | null>('1.0.0').asReadonly(), refresh: refreshHubVersion } }
      ],
    });
  });

  // Un sync complet n'amorce plus un statut actif (décision #191) : la partie suit son cycle, les buzzers viennent d'un sync partiel, reçu avant : le hub ne décrit aucune partie avant qu'elle existe.
  const gameIsAt = (status: GameStatus) => {
    const gameState = TestBed.inject(GameStateService);
    hubMessages.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: ['quiz_buzzer_01'] }));
    gameAt(gameState, message => hubMessages.next(JSON.stringify(message)), status);
  };

  // Les pages de contenu attendent le premier sync du hub (décision #356) : ici, il dit qu'aucune partie n'est en cours.
  const hubSaysNoGame = () => {
    TestBed.inject(GameStateService);
    hubMessages.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: [] }));
  };

  it('renders the dashboard on /dashboard when the session is ready', async () => {
    const harness = await RouterTestingHarness.create('/dashboard');

    const page = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="dashboard"]');
    expect(page).not.toBeNull();
  });

  it('redirects /dashboard to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/dashboard');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('renders the themes page on /content/themes when the session is ready', async () => {
    hubSaysNoGame();
    const harness = await RouterTestingHarness.create('/content/themes');

    const page = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="themes-title"]');
    expect(page).not.toBeNull();
  });

  it('redirects /content/themes to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/content/themes');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('renders the questions page on /content/questions when the session is ready', async () => {
    hubSaysNoGame();
    const harness = await RouterTestingHarness.create('/content/questions');

    const page = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="questions-title"]');
    expect(page).not.toBeNull();
  });

  it('renders the quiz list on /content/quizzes when the session is ready', async () => {
    hubSaysNoGame();
    const harness = await RouterTestingHarness.create('/content/quizzes');

    const page = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="quizzes-title"]');
    expect(page).not.toBeNull();
  });

  it('renders the jingle list, titled "Jingles", on /content/sounds when the session is ready (US-ANG-002 CA-20, decision #102)', async () => {
    hubSaysNoGame();
    const harness = await RouterTestingHarness.create('/content/sounds');

    const title = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="sounds-title"]');
    expect(title?.textContent?.trim()).toBe('Jingles');
  });

  it('redirects /content/sounds to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/content/sounds');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('redirects /content/quizzes to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/content/quizzes');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('renders the quiz form on /content/quizzes/new when the session is ready', async () => {
    hubSaysNoGame();
    const harness = await RouterTestingHarness.create('/content/quizzes/new');

    const page = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="quiz-form-title"]');
    expect(page).not.toBeNull();
  });

  it('redirects /content/quizzes/new to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/content/quizzes/new');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('renders the quiz form in edit mode on /content/quizzes/:id when the session is ready, and still creates on /content/quizzes/new (CA-26)', async () => {
    hubSaysNoGame();
    const harness = await RouterTestingHarness.create('/content/quizzes/0190a1b2-0000-7000-8000-000000000001');
    const titleOf = () => (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="quiz-form-title"]')?.textContent?.trim();
    const editTitle = titleOf();

    await harness.navigateByUrl('/content/quizzes/new');

    expect(editTitle).toBe('Modifier le quiz');
    expect(titleOf()).toBe('Nouveau quiz');
  });

  it('redirects /content/quizzes/:id to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/content/quizzes/0190a1b2-0000-7000-8000-000000000001');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('renders the question form on /content/questions/new when the session is ready', async () => {
    hubSaysNoGame();
    const harness = await RouterTestingHarness.create('/content/questions/new');

    const page = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="question-form-title"]');
    expect(page).not.toBeNull();
  });

  it('renders the question form in edit mode on /content/questions/:id when the session is ready, and still creates on /content/questions/new', async () => {
    hubSaysNoGame();
    const harness = await RouterTestingHarness.create('/content/questions/0190a1b2-0000-7000-8000-000000000001');
    const titleOf = () => (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="question-form-title"]')?.textContent?.trim();
    const editTitle = titleOf();

    await harness.navigateByUrl('/content/questions/new');

    expect(editTitle).toBe('Quel est le plus grand océan ?');
    expect(titleOf()).toBe('Nouvelle question');
  });

  // US-ANG-003 CA-61 et US-ANG-011 CA-30 : les quatre routes des deux formulaires portent la garde de sortie.
  it.each([
    { url: '/content/questions/new', field: 'title-input' },
    { url: '/content/questions/0190a1b2-0000-7000-8000-000000000001', field: 'title-input' },
    { url: '/content/quizzes/new', field: 'name-input' },
    { url: '/content/quizzes/0190a1b2-0000-7000-8000-000000000001', field: 'name-input' },
  ])('asks before leaving $url once its form has changed, and stays there when the master goes on editing', async ({ url, field }) => {
    hubSaysNoGame();
    const ask = vi.spyOn(TestBed.inject(ConfirmationService), 'ask').mockResolvedValue(false);
    const harness = await RouterTestingHarness.create(url);
    const input = (harness.fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`[data-testid="${field}"]`) as HTMLInputElement;
    input.value = 'Une saisie en cours';
    input.dispatchEvent(new Event('input'));

    await TestBed.inject(Router).navigateByUrl('/dashboard');

    expect(ask).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).url).toBe(url);
  });

  it('redirects /content/questions/:id to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/content/questions/0190a1b2-0000-7000-8000-000000000001');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('redirects /content/questions/new to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/content/questions/new');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('redirects /content/questions to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/content/questions');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('renders the game creation page on /games/new when the session is ready', async () => {
    const harness = await RouterTestingHarness.create('/games/new');

    const page = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="game-create-title"]');
    expect(page).not.toBeNull();
  });

  it('US-ANG-012 CA-3: renders the add a buzzer page on /buzzers/add when the session is ready', async () => {
    const harness = await RouterTestingHarness.create('/buzzers/add');

    const page = (harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="buzzer-add-title"]');
    expect(page).not.toBeNull();
  });

  it('US-ANG-012 CA-3: redirects /buzzers/add to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/buzzers/add');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('redirects /games/new to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/games/new');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  describe('the list of the games', () => {
    const titleOf = (harness: RouterTestingHarness) =>
      (harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="games-title"]');

    it('renders the games page on /games when the session is ready', async () => {
      const harness = await RouterTestingHarness.create('/games');

      expect(titleOf(harness)).not.toBeNull();
    });

    it('redirects /games to the error page when the session is not ready', async () => {
      sessionReady = false;

      await RouterTestingHarness.create('/games');

      expect(TestBed.inject(Router).url).toBe('/error');
    });

    it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_OPEN'])('stays open while a game is %s, without any guard', async status => {
      gameIsAt(status);

      const harness = await RouterTestingHarness.create('/games');

      expect(TestBed.inject(Router).url).toBe('/games');
      expect(titleOf(harness)).not.toBeNull();
    });

    describe('the view button of a pending game', () => {
      const root = (harness: RouterTestingHarness) => harness.fixture.nativeElement as HTMLElement;
      const openList = async () => {
        listedGames = [{ id: 'game-1', quizId: 'quiz-1', status: 'PENDING', createdAt: '2026-12-03T09:00:00.000Z', participantCount: 2 }];
        const harness = await RouterTestingHarness.create('/games');
        hubMessages.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: ['quiz_buzzer_01'] }));
        return harness;
      };
      const clickView = async (harness: RouterTestingHarness) => {
        root(harness).querySelector<HTMLButtonElement>('[data-testid="game-view"]')?.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
      };

      it('opens the lobby of that game, with its participants and the buzzers already connected (006 CA-5)', async () => {
        readGame = async () => ({ id: 'game-1', quizId: 'quiz-1', status: 'PENDING', participants: [{ order: 1, name: 'Alice' }, { order: 2, name: 'Bob' }] });
        const harness = await openList();

        await clickView(harness);

        expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
        expect(Array.from(root(harness).querySelectorAll('[data-testid="participant-name"]')).map(name => name.textContent?.trim())).toEqual(['Alice', 'Bob']);
        expect(Array.from(root(harness).querySelectorAll('[data-testid="participant-buzzer"]')).map(buzzer => buzzer.textContent?.trim())).toEqual(['quiz_buzzer_01', 'En attente']);
        expect(TestBed.inject(GameStateService).state()).toMatchObject({ gameId: 'game-1', quizId: 'quiz-1', status: 'PENDING' });
      });

      it('stays on /games, not sent to the dashboard, when the game cannot be read', async () => {
        readGame = () => Promise.reject(new Error('hub down'));
        const harness = await openList();

        await clickView(harness);

        expect(TestBed.inject(Router).url).toBe('/games');
        expect(TestBed.inject(GameStateService).isPiloting()).toBe(false);
      });
    });
  });

  describe('the lobby', () => {
    it('renders the lobby on /pilot/lobby when a game is pending', async () => {
      gameIsAt('PENDING');

      const harness = await RouterTestingHarness.create('/pilot/lobby');

      expect((harness.fixture.nativeElement as HTMLElement).querySelector('app-lobby')).not.toBeNull();
    });

    it('shows the top bar and the sidebar around the lobby', async () => {
      gameIsAt('PENDING');

      const harness = await RouterTestingHarness.create('/pilot/lobby');

      const root = harness.fixture.nativeElement as HTMLElement;
      expect(root.querySelector('[data-testid="top-bar"]')).not.toBeNull();
      expect(root.querySelector('[data-testid="sidebar"]')).not.toBeNull();
    });

    it('redirects /pilot/lobby to the error page when the session is not ready', async () => {
      sessionReady = false;
      gameIsAt('PENDING');

      await RouterTestingHarness.create('/pilot/lobby');

      expect(TestBed.inject(Router).url).toBe('/error');
    });

    it.each<GameStatus>(['COMPLETED', 'IN_ERROR'])('sends /pilot/lobby to the dashboard when the game is %s (CA-1)', async status => {
      gameIsAt(status);

      await RouterTestingHarness.create('/pilot/lobby');

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('sends /pilot/lobby to the dashboard when the hub says that no game is known (CA-1)', async () => {
      TestBed.inject(GameStateService);
      hubMessages.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: [] }));

      await RouterTestingHarness.create('/pilot/lobby');

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it.each<GameStatus>(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])('sends /pilot/lobby to the pilot screen when the game is already %s (CA-2)', async status => {
      gameIsAt(status);

      const harness = await RouterTestingHarness.create('/pilot/lobby');

      expect(TestBed.inject(Router).url).toBe('/pilot/play');
      expect((harness.fixture.nativeElement as HTMLElement).querySelector('app-lobby')).toBeNull();
    });
  });

  describe('the pilot screen', () => {
    it.each<GameStatus>(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_CLOSED'])('renders the pilot screen on /pilot/play when the game is %s (CA-1)', async status => {
      gameIsAt(status);

      const harness = await RouterTestingHarness.create('/pilot/play');

      expect((harness.fixture.nativeElement as HTMLElement).querySelector('app-play')).not.toBeNull();
    });

    it('shows the top bar and the sidebar around the pilot screen', async () => {
      gameIsAt('OPEN');

      const harness = await RouterTestingHarness.create('/pilot/play');

      const root = harness.fixture.nativeElement as HTMLElement;
      expect(root.querySelector('[data-testid="top-bar"]')).not.toBeNull();
      expect(root.querySelector('[data-testid="sidebar"]')).not.toBeNull();
    });

    it('redirects /pilot/play to the error page when the session is not ready', async () => {
      sessionReady = false;
      gameIsAt('OPEN');

      await RouterTestingHarness.create('/pilot/play');

      expect(TestBed.inject(Router).url).toBe('/error');
    });

    it.each<GameStatus>(['COMPLETED', 'IN_ERROR'])('sends /pilot/play to the dashboard when the game is %s', async status => {
      gameIsAt(status);

      await RouterTestingHarness.create('/pilot/play');

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('sends /pilot/play to the dashboard when the hub says that no game is in progress, as after a reload', async () => {
      TestBed.inject(GameStateService);
      hubMessages.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: [] }));

      await RouterTestingHarness.create('/pilot/play');

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    // Un rechargement de la page sur le pilotage : rien n'est en mémoire, le premier sync du hub porte la partie démarrée (décision #346).
    it.each<GameStatus>(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])('keeps /pilot/play when the first sync of the hub brings a game that is %s, as after a reload', async status => {
      TestBed.inject(GameStateService);
      const opening = RouterTestingHarness.create('/pilot/play');
      hubMessages.next(JSON.stringify(fullSync({ status, question_index: 0 })));

      await opening;

      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });

    it('takes the master from the lobby to the pilot screen once the hub has started the game, with the title button ready', async () => {
      TestBed.overrideProvider(GameService, { useValue: { start: () => Promise.resolve({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }] }) } });
      gameIsAt('PENDING');
      const harness = await RouterTestingHarness.create('/pilot/lobby');

      (harness.fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="start-game"]')?.click();
      await harness.fixture.whenStable();

      const root = harness.fixture.nativeElement as HTMLElement;
      expect(TestBed.inject(Router).url).toBe('/pilot/play');
      expect(root.querySelector('app-lobby')).toBeNull();
      expect(root.querySelector<HTMLButtonElement>('[data-testid="trigger-title"]')?.disabled).toBe(false);
    });
  });

  describe('the final results', () => {
    const podiumNames = (harness: RouterTestingHarness) =>
      Array.from((harness.fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="podium-name"]')).map(node => node.textContent?.trim());

    it('reopens /pilot/results with the ranking when the page is reloaded and the first sync of the hub carries the finished game (decision #191)', async () => {
      TestBed.inject(GameStateService);

      const opening = RouterTestingHarness.create('/pilot/results');
      // Le hub répond après que la navigation a atteint le guard : celui-ci attend.
      setTimeout(() => hubMessages.next(JSON.stringify(completedSync())));
      const harness = await opening;

      expect(TestBed.inject(Router).url).toBe('/pilot/results');
      expect(podiumNames(harness)).toEqual(['Tom', 'Léa', 'Max']);
    });

    it('takes the master from the pilot screen to the results when a sync says that the same game is COMPLETED, as a game_completed missed during a cut would have', async () => {
      gameIsAt('QUESTION_CLOSED');
      const harness = await RouterTestingHarness.create('/pilot/play');

      hubMessages.next(JSON.stringify(completedSync()));
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/pilot/results');
      expect(podiumNames(harness)).toEqual(['Tom', 'Léa', 'Max']);
    });

    it('sends the master to the dashboard when a sync says that another game is COMPLETED: the game he pilots is gone (US-ANG-008 CA-94, refines decision #195)', async () => {
      gameIsAt('QUESTION_CLOSED');
      const harness = await RouterTestingHarness.create('/pilot/play');

      hubMessages.next(JSON.stringify(completedSync({ game_id: 'game-0' })));
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('does not take anybody to the results on a COMPLETED sync when no page of the game is open', async () => {
      const harness = await RouterTestingHarness.create('/dashboard');

      hubMessages.next(JSON.stringify(completedSync()));
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('opens the results of a finished game by its address, with no game in memory, behind the top bar and the sidebar (US-ANG-008 CA-41, CA-43)', async () => {
      const harness = await RouterTestingHarness.create('/games/game-1/results');
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();

      const root = harness.fixture.nativeElement as HTMLElement;
      expect(TestBed.inject(Router).url).toBe('/games/game-1/results');
      expect(podiumNames(harness)).toEqual(['Léa']);
      expect(root.querySelector('[data-testid="top-bar"]')).not.toBeNull();
      expect(root.querySelector('[data-testid="sidebar"]')).not.toBeNull();
    });

    it('redirects /games/:id/results to the error page when the session is not ready', async () => {
      sessionReady = false;

      await RouterTestingHarness.create('/games/game-1/results');

      expect(TestBed.inject(Router).url).toBe('/error');
    });

    it('renders the results screen on /pilot/results once the hub has announced game_completed', async () => {
      TestBed.inject(GameStateService);
      hubMessages.next(JSON.stringify(gameCompleted()));

      const harness = await RouterTestingHarness.create('/pilot/results');

      expect((harness.fixture.nativeElement as HTMLElement).querySelector('app-game-results')).not.toBeNull();
    });

    it('shows the top bar and the sidebar around the results screen', async () => {
      TestBed.inject(GameStateService);
      hubMessages.next(JSON.stringify(gameCompleted()));

      const harness = await RouterTestingHarness.create('/pilot/results');

      const root = harness.fixture.nativeElement as HTMLElement;
      expect(root.querySelector('[data-testid="top-bar"]')).not.toBeNull();
      expect(root.querySelector('[data-testid="sidebar"]')).not.toBeNull();
    });

    it('redirects /pilot/results to the error page when the session is not ready', async () => {
      sessionReady = false;
      TestBed.inject(GameStateService);
      hubMessages.next(JSON.stringify(gameCompleted()));

      await RouterTestingHarness.create('/pilot/results');

      expect(TestBed.inject(Router).url).toBe('/error');
    });

    it('sends /pilot/results to the dashboard when no game is known, as after a reload of the page', async () => {
      TestBed.inject(GameStateService);
      hubMessages.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: [] }));

      await RouterTestingHarness.create('/pilot/results');

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_CLOSED', 'IN_ERROR'])('sends /pilot/results to the dashboard when the game is %s', async status => {
      gameIsAt(status);

      await RouterTestingHarness.create('/pilot/results');

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('takes the master from the last question to the podium when the hub sends game_completed, and from there to the game creation page', async () => {
      gameIsAt('OPEN');
      const harness = await RouterTestingHarness.create('/pilot/play');
      [questionTitle(), questionChoices(), questionResultSummary(), gameCompleted()].forEach(message => hubMessages.next(JSON.stringify(message)));
      await harness.fixture.whenStable();

      const root = harness.fixture.nativeElement as HTMLElement;
      expect(TestBed.inject(Router).url).toBe('/pilot/results');
      expect(root.querySelector('app-play')).toBeNull();
      expect(Array.from(root.querySelectorAll('[data-testid="podium-name"]')).map(node => node.textContent?.trim())).toEqual(['Tom', 'Léa', 'Max']);

      root.querySelector<HTMLButtonElement>('[data-testid="new-game"]')?.click();
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/games/new');
    });
  });

  it('no longer serves the themes page on /themes', async () => {
    await expect(RouterTestingHarness.create('/themes')).rejects.toThrow();
  });

  it('redirects the root to the dashboard when the session is ready', async () => {
    await RouterTestingHarness.create('/');

    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });

  it('redirects the root to the error page when the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('renders the error page on /error', async () => {
    TestBed.inject(ErrorService).notFound();

    const harness = await RouterTestingHarness.create('/error');

    const page = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="error-screen"]');
    expect(page).not.toBeNull();
  });

  it('redirects /error to the dashboard when no error is set and the session is ready', async () => {
    await RouterTestingHarness.create('/error');

    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });

  it('stays on /error without redirecting when no error is set and the session is not ready', async () => {
    sessionReady = false;

    await RouterTestingHarness.create('/error');

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('keeps the error page readable after returning home when the session is not ready', async () => {
    sessionReady = false;
    TestBed.inject(ErrorService).notFound();
    const harness = await RouterTestingHarness.create('/error');
    const homeButton = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="home-button"]') as HTMLButtonElement;

    homeButton.click();
    await harness.fixture.whenStable();

    const page = (harness.fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="error-screen"]');
    expect(TestBed.inject(Router).url).toBe('/error');
    expect(page).not.toBeNull();
  });

  describe('the top bar', () => {
    const topBarIn = (harness: RouterTestingHarness) =>
      (harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="top-bar"]');

    it('is shown on /dashboard', async () => {
      const harness = await RouterTestingHarness.create('/dashboard');

      expect(topBarIn(harness)).not.toBeNull();
    });

    it('is shown on /content/themes', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/content/themes');

      expect(topBarIn(harness)).not.toBeNull();
    });

    it('is shown only once on a protected page', async () => {
      const harness = await RouterTestingHarness.create('/dashboard');

      const bars = (harness.fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="top-bar"]');
      expect(bars.length).toBe(1);
    });

    it('stays when navigating from /dashboard to /content/themes', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/dashboard');

      await harness.navigateByUrl('/content/themes');

      expect(topBarIn(harness)).not.toBeNull();
      expect((harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="themes-title"]'))
        .not.toBeNull();
    });

    it('is shown on /content/questions', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/content/questions');

      expect(topBarIn(harness)).not.toBeNull();
    });

    it('is not shown on /error', async () => {
      TestBed.inject(ErrorService).notFound();

      const harness = await RouterTestingHarness.create('/error');

      expect(topBarIn(harness)).toBeNull();
    });

    it('is not shown when /dashboard redirects to the error page', async () => {
      sessionReady = false;

      const harness = await RouterTestingHarness.create('/dashboard');

      expect(topBarIn(harness)).toBeNull();
    });

    it('is not shown on /playground', async () => {
      const harness = await RouterTestingHarness.create('/playground');

      expect((harness.fixture.nativeElement as HTMLElement).querySelector('app-playground')).not.toBeNull();
      expect(topBarIn(harness)).toBeNull();
    });
  });

  // US-ANG-002 CA-39 : « Accueil », puis la section et la page, avec les titres des pages.
  describe('the breadcrumb of the top bar', () => {
    const breadcrumbIn = (harness: RouterTestingHarness) =>
      Array.from((harness.fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="breadcrumb-item"]')).map(item => item.textContent?.trim());

    it.each([
      ['/dashboard', ['Accueil', 'Tableau de bord']],
      ['/content/themes', ['Accueil', 'Thèmes']],
      ['/content/questions', ['Accueil', 'Questions']],
      ['/content/questions/new', ['Accueil', 'Questions', 'Nouvelle question']],
      ['/content/questions/0190a0b4-0000-7000-8000-000000000001', ['Accueil', 'Questions', 'Modifier la question']],
      ['/content/quizzes', ['Accueil', 'Quiz']],
      ['/content/quizzes/new', ['Accueil', 'Quiz', 'Nouveau quiz']],
      ['/content/quizzes/0190a0b4-0000-7000-8000-000000000002', ['Accueil', 'Quiz', 'Modifier le quiz']],
      ['/content/sounds', ['Accueil', 'Jingles']],
      ['/games', ['Accueil', 'Parties']],
      ['/games/new', ['Accueil', 'Parties', 'Nouvelle partie']],
      ['/buzzers/add', ['Accueil', 'Buzzers', 'Ajouter']],
    ])('reads %s as %j', async (url, trail) => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create(url);

      expect(breadcrumbIn(harness)).toEqual(trail);
    });

    it('reads /pilot/lobby as Accueil / Parties / Lobby', async () => {
      gameIsAt('PENDING');

      const harness = await RouterTestingHarness.create('/pilot/lobby');

      expect(breadcrumbIn(harness)).toEqual(['Accueil', 'Parties', 'Lobby']);
    });

    it('reads /pilot/play as Accueil / Parties / Pilotage', async () => {
      gameIsAt('OPEN');

      const harness = await RouterTestingHarness.create('/pilot/play');

      expect(breadcrumbIn(harness)).toEqual(['Accueil', 'Parties', 'Pilotage']);
    });

    it('reads /pilot/results as Accueil / Parties / Résultats finaux', async () => {
      TestBed.inject(GameStateService);
      hubMessages.next(JSON.stringify(gameCompleted()));

      const harness = await RouterTestingHarness.create('/pilot/results');

      expect(breadcrumbIn(harness)).toEqual(['Accueil', 'Parties', 'Résultats finaux']);
    });

    it('follows a navigation from the dashboard to a content page', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/dashboard');

      await harness.navigateByUrl('/content/quizzes/new');

      expect(breadcrumbIn(harness)).toEqual(['Accueil', 'Quiz', 'Nouveau quiz']);
    });
  });

  describe('the hub version in the top bar', () => {
    const versionIn = (harness: RouterTestingHarness) =>
      (harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="hub-version"]');
    it.each(['/dashboard', '/content/themes', '/content/questions', '/games/new'])('is shown on %s', async url => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create(url);

      expect(versionIn(harness)?.textContent?.trim()).toBe('· hub v1.0.0');
    });

    it.each<[string, GameStatus]>([['/pilot/lobby', 'PENDING'], ['/pilot/play', 'OPEN']])('is shown on %s', async (url, status) => {
      hubSaysNoGame();
      gameIsAt(status);

      const harness = await RouterTestingHarness.create(url);

      expect(versionIn(harness)?.textContent?.trim()).toBe('· hub v1.0.0');
    });

    it('is shown on /pilot/results', async () => {
      TestBed.inject(GameStateService);
      hubMessages.next(JSON.stringify(gameCompleted()));

      const harness = await RouterTestingHarness.create('/pilot/results');

      expect(versionIn(harness)?.textContent?.trim()).toBe('· hub v1.0.0');
    });

    it('is never shown on /error', async () => {
      TestBed.inject(ErrorService).notFound();

      const harness = await RouterTestingHarness.create('/error');

      expect(versionIn(harness)).toBeNull();
    });

    it('is asked of the hub once for a visit that crosses several protected pages', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/dashboard');

      await harness.navigateByUrl('/content/themes');
      await harness.navigateByUrl('/content/questions');

      expect(refreshHubVersion).toHaveBeenCalledTimes(1);
    });

    it('is asked of the hub again once the shell is recreated by a return home from /error', async () => {
      const harness = await RouterTestingHarness.create('/dashboard');
      TestBed.inject(ErrorService).notFound();
      await harness.navigateByUrl('/error');
      expect(refreshHubVersion).toHaveBeenCalledTimes(1);

      (harness.fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="home-button"]')?.click();
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/dashboard');
      expect(refreshHubVersion).toHaveBeenCalledTimes(2);
    });
  });

  describe('the sidebar', () => {
    const sidebarIn = (harness: RouterTestingHarness) =>
      (harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="sidebar"]');

    it('is shown on /dashboard', async () => {
      const harness = await RouterTestingHarness.create('/dashboard');

      expect(sidebarIn(harness)).not.toBeNull();
    });

    it('is shown on /content/themes', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/content/themes');

      expect(sidebarIn(harness)).not.toBeNull();
    });

    it('is shown only once on a protected page', async () => {
      const harness = await RouterTestingHarness.create('/dashboard');

      const sidebars = (harness.fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="sidebar"]');
      expect(sidebars.length).toBe(1);
    });

    it('stays, with the highlight following the route, when navigating from /dashboard to /content/themes', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/dashboard');

      await harness.navigateByUrl('/content/themes');

      const root = harness.fixture.nativeElement as HTMLElement;
      expect(sidebarIn(harness)).not.toBeNull();
      expect(root.querySelector('[data-testid="nav-themes"]')?.getAttribute('aria-current')).toBe('page');
      expect(root.querySelector('[data-testid="nav-dashboard"]')?.hasAttribute('aria-current')).toBe(false);
    });

    it('is shown on /content/questions, with "Questions" highlighted', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/content/questions');

      const root = harness.fixture.nativeElement as HTMLElement;
      expect(sidebarIn(harness)).not.toBeNull();
      expect(root.querySelector('[data-testid="nav-questions"]')?.getAttribute('aria-current')).toBe('page');
      expect(root.querySelector('[data-testid="nav-themes"]')?.hasAttribute('aria-current')).toBe(false);
    });

    it('is shown on /content/quizzes, with "Quiz" highlighted', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/content/quizzes');

      const root = harness.fixture.nativeElement as HTMLElement;
      expect(sidebarIn(harness)).not.toBeNull();
      expect(root.querySelector('[data-testid="nav-quizzes"]')?.getAttribute('aria-current')).toBe('page');
      expect(root.querySelector('[data-testid="nav-questions"]')?.hasAttribute('aria-current')).toBe(false);
    });

    it('is not shown on /error', async () => {
      TestBed.inject(ErrorService).notFound();

      const harness = await RouterTestingHarness.create('/error');

      expect(sidebarIn(harness)).toBeNull();
    });

    it('is not shown when /dashboard redirects to the error page', async () => {
      sessionReady = false;

      const harness = await RouterTestingHarness.create('/dashboard');

      expect(sidebarIn(harness)).toBeNull();
    });

    it('is not shown on /playground', async () => {
      const harness = await RouterTestingHarness.create('/playground');

      expect((harness.fixture.nativeElement as HTMLElement).querySelector('app-playground')).not.toBeNull();
      expect(sidebarIn(harness)).toBeNull();
    });
  });

  describe('the content pages while a game is in progress', () => {
    // La promesse se résout au lieu de rejeter, et `failedNavigations` garde l'adresse d'une navigation qui échoue : aucune ici.
    let failedNavigations: string[];

    beforeEach(() => {
      failedNavigations = [];
      TestBed.configureTestingModule({
        providers: [provideRouter(routes, withRouterConfig({ resolveNavigationPromiseOnError: true }))]
      });
      TestBed.inject(Router).events.subscribe(event => {
        if (event instanceof NavigationError) failedNavigations.push(event.url);
      });
    });

    it('sends /content/themes to the lobby when the game is pending', async () => {
      gameIsAt('PENDING');

      await RouterTestingHarness.create('/content/themes');

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
    });

    it('sends /content/themes to the play page when the game is open', async () => {
      gameIsAt('OPEN');

      await RouterTestingHarness.create('/content/themes');

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });

    it('sends /content/questions to the lobby when the game is pending', async () => {
      gameIsAt('PENDING');

      await RouterTestingHarness.create('/content/questions');

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
    });

    it.each([
      ['/content/questions/new', 'PENDING', '/pilot/lobby'],
      ['/content/questions/new', 'OPEN', '/pilot/play'],
      ['/content/questions/0190a1b2-0000-7000-8000-000000000001', 'PENDING', '/pilot/lobby'],
      ['/content/questions/0190a1b2-0000-7000-8000-000000000001', 'OPEN', '/pilot/play'],
      ['/content/quizzes/new', 'PENDING', '/pilot/lobby'],
      ['/content/quizzes/new', 'OPEN', '/pilot/play'],
      ['/content/quizzes/0190a1b2-0000-7000-8000-000000000001', 'PENDING', '/pilot/lobby'],
      ['/content/quizzes/0190a1b2-0000-7000-8000-000000000001', 'OPEN', '/pilot/play'],
    ] as const)('sends %s to the game page of a %s game, %s, like every page of the content group', async (url, status, page) => {
      gameIsAt(status);

      await RouterTestingHarness.create(url);

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe(page);
    });

    it.each([
      ['PENDING', '/pilot/lobby'],
      ['OPEN', '/pilot/play'],
    ] as const)('sends /content/quizzes to the game page of a %s game, %s, like every page of the content group', async (status, page) => {
      gameIsAt(status);

      await RouterTestingHarness.create('/content/quizzes');

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe(page);
    });

    it.each([
      ['PENDING', '/pilot/lobby'],
      ['OPEN', '/pilot/play'],
    ] as const)('sends /content/sounds to the game page of a %s game, %s, like every page of the content group (US-ANG-002 CA-22)', async (status, page) => {
      gameIsAt(status);

      await RouterTestingHarness.create('/content/sounds');

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe(page);
    });

    it('sends /content/questions to the play page when the game is open', async () => {
      gameIsAt('OPEN');

      await RouterTestingHarness.create('/content/questions');

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });

    it.each([
      ['/content/themes', '/content/questions'],
      ['/content/questions', '/content/themes'],
    ])('sends the navigation from %s to %s to the lobby, once the game has been created', async (from, to) => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create(from);
      gameIsAt('PENDING');

      await harness.navigateByUrl(to);

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/pilot/lobby');
    });

    it('lets the navigation from /content/themes to /content/questions through when no game is in progress', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/content/themes');

      await harness.navigateByUrl('/content/questions');

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/content/questions');
    });

    it('lets the navigation from /content/themes to /content/questions through when the application is disconnected', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/content/themes');
      gameIsAt('OPEN');
      disconnected.set(true);

      await harness.navigateByUrl('/content/questions');

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/content/questions');
    });

    it('lets the navigation from /content/themes to /content/questions through when the game is completed', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/content/themes');
      gameIsAt('COMPLETED');

      await harness.navigateByUrl('/content/questions');

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/content/questions');
    });

    it('keeps the open content page when a game starts, until the user navigates', async () => {
      hubSaysNoGame();
      const harness = await RouterTestingHarness.create('/content/questions');

      gameIsAt('OPEN');
      await harness.fixture.whenStable();

      expect(failedNavigations).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/content/questions');
      expect((harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="questions-title"]'))
        .not.toBeNull();
    });

    it('serves /content/themes when the application is disconnected, whatever the game', async () => {
      gameIsAt('OPEN');
      disconnected.set(true);

      const harness = await RouterTestingHarness.create('/content/themes');

      expect((harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="themes-title"]'))
        .not.toBeNull();
    });

    it('serves /content/themes when the game is completed', async () => {
      gameIsAt('COMPLETED');

      const harness = await RouterTestingHarness.create('/content/themes');

      expect((harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="themes-title"]'))
        .not.toBeNull();
    });

    it('still serves /dashboard', async () => {
      gameIsAt('OPEN');

      const harness = await RouterTestingHarness.create('/dashboard');

      expect((harness.fixture.nativeElement as HTMLElement).querySelector('[data-testid="dashboard"]'))
        .not.toBeNull();
    });
  });
});
