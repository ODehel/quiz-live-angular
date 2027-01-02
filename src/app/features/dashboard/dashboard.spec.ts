import { ComponentFixture, TestBed } from '@angular/core/testing';
import { importProvidersFrom, signal } from '@angular/core';
import { ArrowRight, BookOpen, CircleHelp, Gamepad2, Lock, LucideAngularModule, Play, Plus, Radio, Trophy } from 'lucide-angular';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { Mocked } from 'vitest';
import { TIMER } from '../../core/timer/timer';
import { Timer } from '../../core/timer/timer.interface';
import { ToastService } from '../../core/toast/toast.service';
import { GameStateService, GameStatus } from '../../core/game-state/game-state.service';
import { gameAt } from '../../core/game-state/game-state.test-helpers';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { GameListPage, GameService } from '../../core/games/game.service';
import { QuestionService } from '../../core/questions/question.service';
import { QuizDetail, QuizService } from '../../core/quizzes/quiz.service';
import { Dashboard } from './dashboard';

@Component({ template: '' })
class NewGamePage {}

@Component({ template: '' })
class PilotPage {}

describe('Dashboard', () => {
  let timer: Mocked<Timer>;
  let incoming: Subject<string>;
  let disconnected: ReturnType<typeof signal<boolean>>;
  let questionCount: Subject<number>;
  let questionCountCalls: number;
  let quizCount: Subject<number>;
  let latestGames: Subject<GameListPage>;
  // Une entrée par lecture `getById` du dashboard : l'identifiant demandé et le flux que le test résout à la main.
  let quizReads: { id: string; response: Subject<QuizDetail> }[];

  const render = () => {
    incoming = new Subject<string>();
    const hub = { messages$: incoming, send: () => {} };
    disconnected = signal(false);
    questionCount = new Subject<number>();
    questionCountCalls = 0;
    quizCount = new Subject<number>();
    latestGames = new Subject<GameListPage>();
    quizReads = [];
    timer = { schedule: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'games/new', component: NewGamePage },
          { path: 'games/:id/results', component: PilotPage },
          { path: 'pilot/lobby', component: PilotPage },
          { path: 'pilot/play', component: PilotPage },
        ]),
        importProvidersFrom(LucideAngularModule.pick({ ArrowRight, BookOpen, CircleHelp, Gamepad2, Lock, Play, Plus, Radio, Trophy })),
        { provide: TIMER, useValue: timer },
        { provide: GameStateService, useFactory: () => new GameStateService(hub) },
        { provide: WebSocketService, useValue: { isDisconnected: disconnected.asReadonly() } },
        { provide: QuestionService, useValue: { count: () => { questionCountCalls++; return questionCount; } } },
        { provide: GameService, useValue: { getAll: () => latestGames, getById: () => new Promise(() => undefined) } },
        {
          provide: QuizService,
          useValue: {
            count: () => quizCount,
            getById: (id: string) => {
              const response = new Subject<QuizDetail>();
              quizReads.push({ id, response });
              return response;
            },
          },
        },
      ],
    });
    return TestBed.createComponent(Dashboard);
  };

  const element = (fixture: ComponentFixture<Dashboard>) => fixture.nativeElement as HTMLElement;
  const textOf = (fixture: ComponentFixture<Dashboard>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  const rowsOf = (fixture: ComponentFixture<Dashboard>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="buzzers-card"] [data-testid="buzzer-name"]'))
      .map(row => row.textContent?.trim());

  it('shows a dash as the number of connected buzzers before any game_state_sync', async () => {
    const fixture = render();

    await fixture.whenStable();

    expect(textOf(fixture, 'buzzers-metric-value')).toBe('—');
  });

  it('shows the number of connected buzzers of a game_state_sync', async () => {
    const fixture = render();

    incoming.next('{"type":"game_state_sync","connected_buzzers":["alice","bob"]}');
    await fixture.whenStable();

    expect(textOf(fixture, 'buzzers-metric-value')).toBe('2');
  });

  const sync = (buzzers: string[]) => incoming.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: buzzers }));
  const connect = (username: string) => incoming.next(JSON.stringify({ type: 'buzzer_connected', username }));
  const disconnect = (username: string) => incoming.next(JSON.stringify({ type: 'buzzer_disconnected', username }));
  // Un sync complet n'amorce plus un statut actif (décision #191) : la partie suit son cycle, la liste des buzzers vient d'un sync partiel.
  const gameIsAt = (status: GameStatus) => {
    const gameState = TestBed.inject(GameStateService);
    sync(['quiz_buzzer_01']);
    gameAt(gameState, message => incoming.next(JSON.stringify(message)), status);
  };

  it('shows 0 when the hub reports that no buzzer is connected', async () => {
    const fixture = render();

    sync([]);
    await fixture.whenStable();

    expect(textOf(fixture, 'buzzers-metric-value')).toBe('0');
  });

  it('follows the buzzers that connect and disconnect once the list is known', async () => {
    const fixture = render();
    sync(['alice']);

    connect('bob');
    await fixture.whenStable();
    expect(textOf(fixture, 'buzzers-metric-value')).toBe('2');

    disconnect('alice');
    await fixture.whenStable();
    expect(textOf(fixture, 'buzzers-metric-value')).toBe('1');
  });

  it('lists the usernames of the connected buzzers under the metric, separated by a comma', async () => {
    const fixture = render();

    sync(['alice', 'bob']);
    await fixture.whenStable();

    expect(textOf(fixture, 'buzzers-metric-subtitle')).toBe('alice, bob');
  });

  it('lists the three usernames without a remainder when exactly three buzzers are connected', async () => {
    const fixture = render();

    sync(['alice', 'bob', 'charlie']);
    await fixture.whenStable();

    expect(textOf(fixture, 'buzzers-metric-subtitle')).toBe('alice, bob, charlie');
  });

  it('adds +1 to the three usernames when four buzzers are connected', async () => {
    const fixture = render();

    sync(['alice', 'bob', 'charlie', 'dave']);
    await fixture.whenStable();

    expect(textOf(fixture, 'buzzers-metric-subtitle')).toBe('alice, bob, charlie +1');
  });

  it('lists the first three usernames then the number of the others when more than three buzzers are connected', async () => {
    const fixture = render();

    sync(['alice', 'bob', 'charlie', 'dave', 'erin']);
    await fixture.whenStable();

    expect(textOf(fixture, 'buzzers-metric-subtitle')).toBe('alice, bob, charlie +2');
  });

  it('lists each connected buzzer in the buzzers card, in the order of the list', async () => {
    const fixture = render();

    sync(['alice', 'bob', 'charlie', 'dave']);
    await fixture.whenStable();

    expect(rowsOf(fixture)).toEqual(['alice', 'bob', 'charlie', 'dave']);
  });

  it('updates the buzzers card as buzzers connect and disconnect', async () => {
    const fixture = render();
    sync(['alice']);

    connect('bob');
    await fixture.whenStable();
    expect(rowsOf(fixture)).toEqual(['alice', 'bob']);

    disconnect('alice');
    await fixture.whenStable();
    expect(rowsOf(fixture)).toEqual(['bob']);
  });

  it('tells that no buzzer is connected, in the card and under the metric, when the hub reports it (CA-11, CA-12)', async () => {
    const fixture = render();

    sync([]);
    await fixture.whenStable();

    expect(rowsOf(fixture)).toEqual([]);
    expect(textOf(fixture, 'no-buzzer-title')).toBe('Aucun buzzer connecté');
    expect(textOf(fixture, 'no-buzzer-description')).toBe('En attente de connexion');
    expect(textOf(fixture, 'buzzers-metric-subtitle')).toBe('aucun connecté');
  });

  it('drops the empty message as soon as a buzzer connects', async () => {
    const fixture = render();
    sync([]);

    connect('alice');
    await fixture.whenStable();

    expect(textOf(fixture, 'no-buzzer-title')).toBeUndefined();
    expect(textOf(fixture, 'buzzers-metric-subtitle')).toBe('alice');
  });

  it.each([
    [[], '0 / 10'],
    [['alice', 'bob'], '2 / 10'],
  ])('counts the connected buzzers %j out of the ten of the hub, in the header of the card (CA-12)', async (buzzers, count) => {
    const fixture = render();

    sync(buzzers);
    await fixture.whenStable();

    expect(textOf(fixture, 'buzzers-count')).toBe(count);
  });

  it('gives each connected buzzer a round with its initial, hidden from assistive technologies', async () => {
    const fixture = render();

    sync(['alice', 'bob']);
    await fixture.whenStable();

    const avatars = Array.from(element(fixture).querySelectorAll('[data-testid="buzzer-avatar"]'));
    expect(avatars.map(avatar => avatar.textContent?.trim())).toEqual(['a', 'b']);
    expect(avatars.map(avatar => avatar.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
  });

  const expectUnknown = (fixture: ComponentFixture<Dashboard>) => {
    expect(textOf(fixture, 'buzzers-metric-value')).toBe('—');
    expect(textOf(fixture, 'buzzers-metric-subtitle')).toBe('');
    expect(element(fixture).querySelector('[data-testid="buzzers-card"]')).not.toBeNull();
    expect(rowsOf(fixture)).toEqual([]);
    expect(textOf(fixture, 'buzzers-count')).toBeUndefined();
    expect(textOf(fixture, 'no-buzzer-title')).toBeUndefined();
  };

  describe('while the list of buzzers has never been received', () => {
    it('shows a dash, no name and an empty card before any message', async () => {
      const fixture = render();

      await fixture.whenStable();

      expectUnknown(fixture);
    });

    it('stays unknown when a buzzer connects alone', async () => {
      const fixture = render();

      connect('alice');
      connect('bob');
      await fixture.whenStable();

      expectUnknown(fixture);
    });

    it('stays unknown when a game_state_sync does not carry the connected buzzers', async () => {
      const fixture = render();

      incoming.next('{"type":"game_state_sync"}');
      await fixture.whenStable();

      expectUnknown(fixture);
    });

    it('stays unknown when the game_state_sync is rejected, as the real hub sends it with objects', async () => {
      const fixture = render();

      incoming.next('{"type":"game_state_sync","connected_buzzers":[{"username":"alice"}]}');
      await fixture.whenStable();

      expectUnknown(fixture);
    });

    it('shows the list of the first game_state_sync in place of the buzzers that connected before it', async () => {
      const fixture = render();
      connect('alice');

      sync(['bob']);
      await fixture.whenStable();

      expect(textOf(fixture, 'buzzers-metric-value')).toBe('1');
      expect(rowsOf(fixture)).toEqual(['bob']);
    });
  });

  // Un username répété dans un game_state_sync n'est gardé qu'une fois (US-ANG-001 CA-30, décision #282) : la liste affichée n'a pas de doublon et aucune clé de suivi dupliquée (NG0955).
  it('lists once a buzzer that a sync repeats, without a duplicated tracking key', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fixture = render();
    sync(['alice', 'bob']);
    await fixture.whenStable();
    // Angular ne contrôle les clés dupliquées que lorsqu'une liste déjà affichée change : on remplace la liste.
    sync(['alice', 'alice', 'bob']);
    await fixture.whenStable();

    expect(rowsOf(fixture)).toEqual(['alice', 'bob']);
    expect([...warn.mock.calls, ...error.mock.calls].flat().join(' ')).not.toContain('NG0955');
    warn.mockRestore();
    error.mockRestore();
  });

  // Les usernames sont uniques (CA-28, CA-30) : chaque ligne est suivie par son username, donc le départ d'un buzzer ne réutilise pas la ligne d'un autre.
  it('keeps the row of a buzzer that stays when the buzzer before it disconnects', async () => {
    const fixture = render();
    sync(['alice', 'bob']);
    await fixture.whenStable();
    const bobRow = element(fixture).querySelectorAll('[data-testid="buzzers-card"] [data-testid="buzzer-row"]')[1];

    disconnect('alice');
    await fixture.whenStable();

    const rows = element(fixture).querySelectorAll('[data-testid="buzzers-card"] [data-testid="buzzer-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toBe(bobRow);
    expect(rowsOf(fixture)).toEqual(['bob']);
  });

  it('keeps showing the last list, never a dash, once the list is known', async () => {
    const fixture = render();
    sync(['alice']);

    incoming.next('{"type":"game_state_sync","connected_buzzers":[{"username":"alice"}]}');
    incoming.next('{"type":"game_state_sync"}');
    disconnect('alice');
    await fixture.whenStable();

    expect(textOf(fixture, 'buzzers-metric-value')).toBe('0');
    expect(rowsOf(fixture)).toEqual([]);
  });

  describe('while the application is disconnected', () => {
    it('shows a dash, no name and an empty card instead of the last known list', async () => {
      const fixture = render();
      sync(['alice', 'bob']);
      await fixture.whenStable();

      disconnected.set(true);
      await fixture.whenStable();

      expectUnknown(fixture);
    });

    it('keeps hiding the buzzers when the list is known and empty, where it would show 0', async () => {
      const fixture = render();
      sync([]);
      disconnected.set(true);
      await fixture.whenStable();

      expectUnknown(fixture);
    });

    it('keeps hiding the buzzers that connect, disconnect or are synced meanwhile', async () => {
      const fixture = render();
      sync(['alice']);
      disconnected.set(true);

      connect('bob');
      sync(['carol', 'dave']);
      disconnect('carol');
      await fixture.whenStable();

      expectUnknown(fixture);
    });

    it('does not hide the buzzers while the application is not disconnected', async () => {
      const fixture = render();

      sync(['alice', 'bob']);
      await fixture.whenStable();

      expect(textOf(fixture, 'buzzers-metric-value')).toBe('2');
      expect(rowsOf(fixture)).toEqual(['alice', 'bob']);
    });
  });

  describe('the questions metric', () => {
    const loadingOf = (fixture: ComponentFixture<Dashboard>) =>
      element(fixture).querySelector('[data-testid="questions-metric-loading"]');

    it('is labelled "Questions"', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textOf(fixture, 'questions-metric-label')).toBe('Questions');
    });

    it('asks the hub for the number of questions once, when the dashboard opens', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(questionCountCalls).toBe(1);
    });

    it('shows the total counted by the hub', async () => {
      const fixture = render();

      questionCount.next(147);
      await fixture.whenStable();

      expect(textOf(fixture, 'questions-metric-value')).toBe('147');
    });

    it('shows 0 when the hub counts no question', async () => {
      const fixture = render();

      questionCount.next(0);
      await fixture.whenStable();

      expect(textOf(fixture, 'questions-metric-value')).toBe('0');
    });

    it('shows a loading indicator in place of the value while the hub has not answered', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(loadingOf(fixture)).not.toBeNull();
      expect(textOf(fixture, 'questions-metric-value')).toBeUndefined();
    });

    it('replaces the loading indicator with the total once the hub answers', async () => {
      const fixture = render();
      await fixture.whenStable();

      questionCount.next(12);
      await fixture.whenStable();

      expect(loadingOf(fixture)).toBeNull();
      expect(textOf(fixture, 'questions-metric-value')).toBe('12');
    });

    it('stops waiting for the hub when the dashboard is destroyed', async () => {
      const fixture = render();
      await fixture.whenStable();

      fixture.destroy();

      expect(questionCount.observed).toBe(false);
    });

    it('shows a dash in place of the loading indicator when the call fails', async () => {
      const fixture = render();
      await fixture.whenStable();

      questionCount.error(new Error('500'));
      await fixture.whenStable();

      expect(loadingOf(fixture)).toBeNull();
      expect(textOf(fixture, 'questions-metric-value')).toBe('—');
    });

    it('does not stop the buzzers from showing when the call fails', async () => {
      const fixture = render();

      questionCount.error(new Error('500'));
      sync(['alice', 'bob']);
      await fixture.whenStable();

      expect(textOf(fixture, 'buzzers-metric-value')).toBe('2');
      expect(rowsOf(fixture)).toEqual(['alice', 'bob']);
    });

    it('does not wait for the buzzers: the total shows before any game_state_sync', async () => {
      const fixture = render();

      questionCount.next(5);
      await fixture.whenStable();

      expect(textOf(fixture, 'questions-metric-value')).toBe('5');
      expect(textOf(fixture, 'buzzers-metric-value')).toBe('—');
    });

    it('keeps showing the total while the application is disconnected', async () => {
      const fixture = render();
      disconnected.set(true);

      questionCount.next(5);
      await fixture.whenStable();

      expect(textOf(fixture, 'questions-metric-value')).toBe('5');
    });

    it('keeps the loading indicator while the application is disconnected and the hub has not answered', async () => {
      const fixture = render();
      disconnected.set(true);

      await fixture.whenStable();

      expect(loadingOf(fixture)).not.toBeNull();
    });
  });

  describe('the quiz and played games metrics', () => {
    const loadingOf = (fixture: ComponentFixture<Dashboard>, metric: string) =>
      element(fixture).querySelector(`[data-testid="${metric}-metric-loading"]`);
    // La première page des parties, la plus récente d'abord, et le total du hub, tous statuts confondus.
    const pageOf = (statuses: GameStatus[], total: number): GameListPage => ({
      games: statuses.map((status, index) => ({ id: `game-${index}`, quizName: 'Géographie', status, createdAt: '2026-12-02T09:05:00.000Z', participantCount: 3 })),
      page: 1, total, totalPages: Math.ceil(total / 4),
    });

    it('are labelled "Quiz" and "Parties jouées"', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textOf(fixture, 'quizzes-metric-label')).toBe('Quiz');
      expect(textOf(fixture, 'games-metric-label')).toBe('Parties jouées');
    });

    it('shows the total of the quizzes counted by the hub, in place of a loading indicator (002 CA-3, CA-4)', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(loadingOf(fixture, 'quizzes')).not.toBeNull();
      expect(textOf(fixture, 'quizzes-metric-value')).toBeUndefined();

      quizCount.next(8);
      await fixture.whenStable();

      expect(loadingOf(fixture, 'quizzes')).toBeNull();
      expect(textOf(fixture, 'quizzes-metric-value')).toBe('8');
    });

    it('shows a dash for the quizzes alone when they cannot be counted (002 CA-5)', async () => {
      const fixture = render();

      quizCount.error(new HttpErrorResponse({ status: 500 }));
      questionCount.next(147);
      latestGames.next(pageOf(['COMPLETED'], 1));
      await fixture.whenStable();

      expect(textOf(fixture, 'quizzes-metric-value')).toBe('—');
      expect(textOf(fixture, 'questions-metric-value')).toBe('147');
      expect(textOf(fixture, 'games-metric-value')).toBe('1');
    });

    it('stops waiting for the quizzes when the dashboard is destroyed', async () => {
      const fixture = render();
      await fixture.whenStable();

      fixture.destroy();

      expect(quizCount.observed).toBe(false);
    });

    it('shows a loading indicator in place of the played games until the hub answers (002 CA-4)', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(loadingOf(fixture, 'games')).not.toBeNull();
      expect(textOf(fixture, 'games-metric-value')).toBeUndefined();

      latestGames.next(pageOf([], 0));
      await fixture.whenStable();

      expect(loadingOf(fixture, 'games')).toBeNull();
      expect(textOf(fixture, 'games-metric-value')).toBe('0');
    });

    it.each<[GameStatus, string]>([
      ['COMPLETED', '42'],
      ['IN_ERROR', '42'],
      ['PENDING', '41'],
      ['OPEN', '41'],
      ['QUESTION_TITLE', '41'],
      ['QUESTION_OPEN', '41'],
      ['QUESTION_BUZZED', '41'],
      ['QUESTION_CLOSED', '41'],
    ])('counts the finished games only: of 42 games, the latest being %s, %s are played (002 CA-3)', async (latest, played) => {
      const fixture = render();

      latestGames.next(pageOf([latest, 'COMPLETED', 'IN_ERROR', 'COMPLETED'], 42));
      await fixture.whenStable();

      expect(textOf(fixture, 'games-metric-value')).toBe(played);
    });

    it('shows a dash for the played games alone when the games cannot be read (002 CA-5)', async () => {
      const fixture = render();

      latestGames.error(new HttpErrorResponse({ status: 500 }));
      quizCount.next(8);
      await fixture.whenStable();

      expect(textOf(fixture, 'games-metric-value')).toBe('—');
      expect(textOf(fixture, 'quizzes-metric-value')).toBe('8');
    });

    it('show their totals while the application is disconnected: they are read by REST and not by the socket', async () => {
      const fixture = render();
      disconnected.set(true);

      quizCount.next(8);
      latestGames.next(pageOf(['COMPLETED'], 1));
      await fixture.whenStable();

      expect(textOf(fixture, 'quizzes-metric-value')).toBe('8');
      expect(textOf(fixture, 'games-metric-value')).toBe('1');
    });
  });

  describe('the metrics as the mockup draws them', () => {
    const metricOf = (fixture: ComponentFixture<Dashboard>, metric: string) =>
      element(fixture).querySelector(`[data-testid="${metric}-metric"]`);

    it.each([
      ['buzzers', 'lucide-radio'],
      ['quizzes', 'lucide-book-open'],
      ['questions', 'lucide-circle-help'],
      ['games', 'lucide-trophy'],
    ])('gives the %s metric its icon, hidden from assistive technologies', async (metric, icon) => {
      const fixture = render();

      await fixture.whenStable();

      const box = metricOf(fixture, metric)?.querySelector('.metric-icon');
      expect(box?.querySelector('svg')?.classList).toContain(icon);
      expect(box?.getAttribute('aria-hidden')).toBe('true');
    });

    it('lights the buzzers metric from the first connected buzzer, and puts it out with the last one', async () => {
      const fixture = render();
      sync([]);
      await fixture.whenStable();
      expect(metricOf(fixture, 'buzzers')?.classList).not.toContain('live');

      connect('alice');
      await fixture.whenStable();
      expect(metricOf(fixture, 'buzzers')?.classList).toContain('live');

      disconnect('alice');
      await fixture.whenStable();
      expect(metricOf(fixture, 'buzzers')?.classList).not.toContain('live');
    });

    it('does not light the buzzers metric while the list is unknown or the application disconnected', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(metricOf(fixture, 'buzzers')?.classList).not.toContain('live');

      sync(['alice']);
      disconnected.set(true);
      await fixture.whenStable();
      expect(metricOf(fixture, 'buzzers')?.classList).not.toContain('live');
    });
  });

  describe('the latest games widget', () => {
    it('lists the games that the hub answers, with the name of their quiz (002 CA-1 and CA-13)', async () => {
      const fixture = render();

      latestGames.next({
        games: [{ id: 'game-1', quizName: 'Cinéma des années 80', status: 'COMPLETED', createdAt: '2026-12-02T09:05:00.000Z', participantCount: 3 }],
        page: 1, total: 1, totalPages: 1,
      });
      latestGames.complete();
      await fixture.whenStable();

      expect(textOf(fixture, 'latest-games-title')).toBe('Dernières parties');
      expect(textOf(fixture, 'latest-game-quiz')).toBe('Cinéma des années 80');
    });

    it('shows a dash in its place and leaves the metrics, the banner and the buzzers card as they are when the games cannot be read (002 CA-5, list part)', async () => {
      const fixture = render();
      gameIsAt('OPEN');

      latestGames.error(new HttpErrorResponse({ status: 500 }));
      questionCount.next(7);
      await fixture.whenStable();

      expect(textOf(fixture, 'latest-games-unavailable')).toBe('—');
      expect(textOf(fixture, 'questions-metric-value')).toBe('7');
      expect(textOf(fixture, 'buzzers-metric-value')).toBe('1');
      expect(rowsOf(fixture)).toEqual(['quiz_buzzer_01']);
      expect(element(fixture).querySelector('[data-testid="active-game-banner"]')).not.toBeNull();
    });
  });

  describe('the banner of the latest game that ended in error (002 CA-41)', () => {
    const gameOf = (id: string, status: GameStatus) =>
      ({ id, quizName: 'Cinéma des années 80', status, createdAt: '2026-12-02T09:05:00.000Z', participantCount: 3 });
    const answer = (fixture: ComponentFixture<Dashboard>, games: GameListPage['games']) => {
      latestGames.next({ games, page: 1, total: games.length, totalPages: 1 });
      latestGames.complete();
      return fixture.whenStable();
    };
    const banner = (fixture: ComponentFixture<Dashboard>) => element(fixture).querySelector('[data-testid="game-in-error-banner"]');

    it('tells that the latest game ended in error, with the name of its quiz', async () => {
      const fixture = render();

      await answer(fixture, [gameOf('game-1', 'IN_ERROR'), gameOf('game-0', 'COMPLETED')]);

      expect(banner(fixture)).not.toBeNull();
      expect(textOf(fixture, 'game-in-error-name')).toBe('Cinéma des années 80');
      expect(textOf(fixture, 'game-in-error-message')).toBe('La dernière partie s\'est terminée en erreur.');
    });

    it('is absent when a more recent game did not end in error, whatever the older ones did', async () => {
      const fixture = render();

      await answer(fixture, [gameOf('game-2', 'COMPLETED'), gameOf('game-1', 'IN_ERROR')]);

      expect(banner(fixture)).toBeNull();
    });

    it('is absent while the games are not answered and when they cannot be read', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(banner(fixture)).toBeNull();

      latestGames.error(new HttpErrorResponse({ status: 500 }));
      await fixture.whenStable();

      expect(banner(fixture)).toBeNull();
    });

    it('is absent when there is no game', async () => {
      const fixture = render();

      await answer(fixture, []);

      expect(banner(fixture)).toBeNull();
    });

    it('is shown while the application is disconnected, as it reads the games by REST and not by the socket', async () => {
      const fixture = render();
      disconnected.set(true);

      await answer(fixture, [gameOf('game-1', 'IN_ERROR')]);

      expect(banner(fixture)).not.toBeNull();
    });

    it('opens the partial results of that game from its button', async () => {
      const fixture = render();
      await answer(fixture, [gameOf('game-1', 'IN_ERROR')]);
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate');

      (element(fixture).querySelector('[data-testid="game-in-error-view"]') as HTMLButtonElement).click();
      await fixture.whenStable();

      expect(textOf(fixture, 'game-in-error-view')).toBe('Voir les résultats partiels');
      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/games', 'game-1', 'results']);
    });
  });

  describe('the requests of the dashboard', () => {
    it('are one GET of the questions (limit 1, no page), one GET of the quizzes (limit 1), one GET of the latest 4 games and one GET of the quiz of the banner, nothing else', async () => {
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          importProvidersFrom(LucideAngularModule.pick({ ArrowRight, BookOpen, CircleHelp, Gamepad2, Lock, Play, Plus, Radio, Trophy })),
          {
            provide: GameStateService,
            // Une partie est pilotée et la liste des buzzers est connue : la bannière est affichée, elle lit son quiz une seule fois.
            useValue: { buzzersKnown: signal(true), connectedBuzzers: signal<string[]>([]), isPiloting: signal(true), status: signal('OPEN'), state: signal({ quizId: 'quiz-1' }) },
          },
          { provide: WebSocketService, useValue: { isDisconnected: signal(false) } },
          provideHttpClient(),
          provideHttpClientTesting(),
        ],
      });
      const httpMock = TestBed.inject(HttpTestingController);
      const fixture = TestBed.createComponent(Dashboard);

      await fixture.whenStable();
      httpMock.expectOne('/api/v1/questions?limit=1').flush({ data: [], page: 1, limit: 1, total: 3, total_pages: 3 });
      httpMock.expectOne('/api/v1/quizzes?page=1&limit=1').flush({ data: [], page: 1, limit: 1, total: 8, total_pages: 8 });
      httpMock.expectOne('/api/v1/games?page=1&limit=4').flush({ data: [], page: 1, limit: 4, total: 0, total_pages: 0 });
      httpMock.expectOne('/api/v1/quizzes/quiz-1').flush({ name: 'Cinéma des années 80', question_ids: [] });
      await fixture.whenStable();

      httpMock.verify();
      expect(textOf(fixture, 'questions-metric-value')).toBe('3');
      expect(textOf(fixture, 'active-game-name')).toBe('Cinéma des années 80');
    });
  });

  describe('the active game banner', () => {
    const bannerOf = (fixture: ComponentFixture<Dashboard>) =>
      element(fixture).querySelector('[data-testid="active-game-banner"]');

    it('is absent before any game_state_sync', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(bannerOf(fixture)).toBeNull();
    });

    it('shows the status of the game being piloted', async () => {
      const fixture = render();

      gameIsAt('OPEN');
      await fixture.whenStable();

      expect(textOf(fixture, 'active-game-status')).toBe('En cours');
    });

    it.each<[GameStatus, string]>([
      ['PENDING', 'En attente'],
      ['OPEN', 'En cours'],
      ['QUESTION_TITLE', 'En cours'],
      ['QUESTION_OPEN', 'En cours'],
      ['QUESTION_BUZZED', 'En cours'],
      ['QUESTION_CLOSED', 'En cours'],
    ])('shows %s as "%s", never the raw status', async (status, label) => {
      const fixture = render();

      gameIsAt(status);
      await fixture.whenStable();

      expect(textOf(fixture, 'active-game-status')).toBe(label);
    });

    it.each<GameStatus>(['COMPLETED', 'IN_ERROR'])('is absent when the game is %s', async status => {
      const fixture = render();

      gameIsAt(status);
      await fixture.whenStable();

      expect(bannerOf(fixture)).toBeNull();
    });

    describe('the quiz name', () => {
      const nameOf = (fixture: ComponentFixture<Dashboard>) => textOf(fixture, 'active-game-name');

      it('shows the name of the quiz of the game being piloted (CA-6)', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        await fixture.whenStable();

        quizReads[0].response.next({ name: 'Cinéma des années 80', question_ids: [] });
        await fixture.whenStable();

        expect(quizReads.map(read => read.id)).toEqual(['quiz-1']);
        expect(nameOf(fixture)).toBe('Cinéma des années 80');
      });

      it('is a dash while the quiz is being read, the banner already shown (decision #93)', async () => {
        const fixture = render();

        gameIsAt('OPEN');
        await fixture.whenStable();

        expect(bannerOf(fixture)).not.toBeNull();
        expect(nameOf(fixture)).toBe('—');
      });

      it('is a dash when the read fails, with neither toast nor other message (decision #93)', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        await fixture.whenStable();

        quizReads[0].response.error(new HttpErrorResponse({ status: 500 }));
        await fixture.whenStable();

        expect(bannerOf(fixture)).not.toBeNull();
        expect(nameOf(fixture)).toBe('—');
        expect(TestBed.inject(ToastService).notifications()).toEqual([]);
      });

      it('is a dash, without any read, when the game has no quiz id', async () => {
        const fixture = render();
        sync(['quiz_buzzer_01']);
        TestBed.inject(GameStateService).state.update(state => ({ ...state, status: 'OPEN', quizId: null }));
        await fixture.whenStable();

        expect(bannerOf(fixture)).not.toBeNull();
        expect(quizReads).toEqual([]);
        expect(nameOf(fixture)).toBe('—');
      });

      it('is not read again when the status changes but the quiz id does not', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        await fixture.whenStable();

        gameIsAt('QUESTION_TITLE');
        await fixture.whenStable();

        expect(quizReads.map(read => read.id)).toEqual(['quiz-1']);
      });

      it('is not read while the banner is absent', async () => {
        const fixture = render();

        gameIsAt('COMPLETED');
        sync(['quiz_buzzer_01']);
        await fixture.whenStable();

        expect(bannerOf(fixture)).toBeNull();
        expect(quizReads).toEqual([]);
      });

      it('follows the quiz id and ignores the late answer of the previous quiz', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        await fixture.whenStable();
        TestBed.inject(GameStateService).state.update(state => ({ ...state, quizId: 'quiz-2' }));
        await fixture.whenStable();

        quizReads[1].response.next({ name: 'Nouveau quiz', question_ids: [] });
        quizReads[0].response.next({ name: 'Ancien quiz', question_ids: [] });
        await fixture.whenStable();

        expect(quizReads.map(read => read.id)).toEqual(['quiz-1', 'quiz-2']);
        expect(nameOf(fixture)).toBe('Nouveau quiz');
      });
    });

    describe('the progression', () => {
      const progressOf = (fixture: ComponentFixture<Dashboard>) => textOf(fixture, 'active-game-progress');
      const withIndex = (questionIndex: number | null) =>
        TestBed.inject(GameStateService).state.update(state => ({ ...state, questionIndex }));
      const quizOf = (total: number) => ({ name: 'Cinéma', question_ids: Array.from({ length: total }, (_, i) => `question-${i}`) });

      it('is a single dash while the game is PENDING, even when the total is known (decisions #96, #260)', async () => {
        const fixture = render();
        gameIsAt('PENDING');
        await fixture.whenStable();

        quizReads[0].response.next(quizOf(3));
        await fixture.whenStable();

        expect(progressOf(fixture)).toBe('—');
      });

      it('is "Question 2 / 3" in OPEN once the first of 3 questions is played: the next question to launch (decisions #260, #306)', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        withIndex(0);
        await fixture.whenStable();

        quizReads[0].response.next(quizOf(3));
        await fixture.whenStable();

        expect(progressOf(fixture)).toBe('Question 2 / 3');
      });

      it('stays at "Question 3 / 3" in OPEN once the last question is played, while the hub ends the game', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        withIndex(2);
        await fixture.whenStable();

        quizReads[0].response.next(quizOf(3));
        await fixture.whenStable();

        expect(progressOf(fixture)).toBe('Question 3 / 3');
      });

      it('is "Question 1 / 3" in OPEN before the first question, when the hub has sent no index yet', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        await fixture.whenStable();

        quizReads[0].response.next(quizOf(3));
        await fixture.whenStable();

        expect(progressOf(fixture)).toBe('Question 1 / 3');
      });

      it.each<GameStatus>(['QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
        'is "Question 3 / 3" in %s at index 2 of a 3-question quiz (the hub counts from 0)', async status => {
          const fixture = render();
          gameIsAt(status);
          withIndex(2);
          await fixture.whenStable();

          quizReads[0].response.next(quizOf(3));
          await fixture.whenStable();

          expect(progressOf(fixture)).toBe('Question 3 / 3');
        });

      it('is a single dash while the quiz is being read, never the index alone', async () => {
        const fixture = render();
        gameIsAt('QUESTION_OPEN');
        withIndex(2);
        await fixture.whenStable();

        expect(progressOf(fixture)).toBe('—');
      });

      it('is a single dash when the read fails', async () => {
        const fixture = render();
        gameIsAt('QUESTION_OPEN');
        withIndex(2);
        await fixture.whenStable();

        quizReads[0].response.error(new HttpErrorResponse({ status: 500 }));
        await fixture.whenStable();

        expect(progressOf(fixture)).toBe('—');
      });

      it('is a single dash, without any read, when the game has no quiz id', async () => {
        const fixture = render();
        sync(['quiz_buzzer_01']);
        TestBed.inject(GameStateService).state.update(state => ({ ...state, status: 'QUESTION_OPEN', quizId: null, questionIndex: 2 }));
        await fixture.whenStable();

        expect(quizReads).toEqual([]);
        expect(progressOf(fixture)).toBe('—');
      });

      it('reads the quiz once for the name and the total, and follows the index without reading again', async () => {
        const fixture = render();
        gameIsAt('QUESTION_TITLE');
        withIndex(0);
        await fixture.whenStable();
        quizReads[0].response.next(quizOf(3));
        await fixture.whenStable();

        withIndex(1);
        await fixture.whenStable();

        expect(quizReads.map(read => read.id)).toEqual(['quiz-1']);
        expect(progressOf(fixture)).toBe('Question 2 / 3');
      });

      it('follows the total of the new quiz: a dash while it is read, never the old total, and ignores the late answer of the old one', async () => {
        const fixture = render();
        gameIsAt('QUESTION_TITLE');
        withIndex(0);
        await fixture.whenStable();
        quizReads[0].response.next(quizOf(3));
        await fixture.whenStable();

        TestBed.inject(GameStateService).state.update(state => ({ ...state, quizId: 'quiz-2' }));
        await fixture.whenStable();
        expect(progressOf(fixture)).toBe('—');

        quizReads[1].response.next(quizOf(5));
        quizReads[0].response.next(quizOf(9));
        await fixture.whenStable();

        expect(progressOf(fixture)).toBe('Question 1 / 5');
      });
    });

    it('leaves no residual element in the DOM when absent', async () => {
      const fixture = render();

      gameIsAt('COMPLETED');
      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid^="active-game"], .active-game-banner')).toBeNull();
    });

    it('opens with the gamepad of the mockup, hidden from assistive technologies', async () => {
      const fixture = render();

      gameIsAt('OPEN');
      await fixture.whenStable();

      const icon = bannerOf(fixture)?.firstElementChild;
      expect(icon?.querySelector('lucide-icon svg')?.classList).toContain('lucide-gamepad-2');
      expect(icon?.getAttribute('aria-hidden')).toBe('true');
    });

    describe('the button to resume the piloting (CA-8, decision #262)', () => {
      const resumeOf = (fixture: ComponentFixture<Dashboard>) =>
        element(fixture).querySelector<HTMLElement>('[data-testid="active-game-banner"] [data-testid="resume-piloting-button"]');
      const clickResume = async (fixture: ComponentFixture<Dashboard>) => {
        resumeOf(fixture)?.click();
        await fixture.whenStable();
      };

      it('reads "Reprendre le pilotage" in the banner', async () => {
        const fixture = render();

        gameIsAt('OPEN');
        await fixture.whenStable();

        expect(resumeOf(fixture)?.textContent?.trim()).toBe('Reprendre le pilotage');
      });

      it.each<[GameStatus, string]>([
        ['PENDING', '/pilot/lobby'],
        ['OPEN', '/pilot/play'],
        ['QUESTION_TITLE', '/pilot/play'],
        ['QUESTION_OPEN', '/pilot/play'],
        ['QUESTION_BUZZED', '/pilot/play'],
        ['QUESTION_CLOSED', '/pilot/play'],
      ])('leads from a %s game to %s', async (status, url) => {
        const fixture = render();
        gameIsAt(status);
        await fixture.whenStable();

        await clickResume(fixture);

        expect(TestBed.inject(Router).url).toBe(url);
      });

      // Test né vert (preuve du choix 5 de #262) : la destination est lue au clic, pas figée à l'affichage de la bannière.
      it('reads the destination at the click, not when the banner appeared', async () => {
        const fixture = render();
        gameIsAt('PENDING');
        await fixture.whenStable();
        expect(resumeOf(fixture)).not.toBeNull();

        TestBed.inject(GameStateService).applyStart({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }] });
        await fixture.whenStable();
        await clickResume(fixture);

        expect(TestBed.inject(Router).url).toBe('/pilot/play');
      });

      it('is a real button with a play icon', async () => {
        const fixture = render();

        gameIsAt('OPEN');
        await fixture.whenStable();

        expect(resumeOf(fixture)?.tagName).toBe('BUTTON');
        expect(resumeOf(fixture)?.querySelector('lucide-icon svg')?.classList).toContain('lucide-play');
      });

      const resumeButtonAnywhere = (fixture: ComponentFixture<Dashboard>) =>
        element(fixture).querySelector('[data-testid="resume-piloting-button"]');

      it('is absent before any game_state_sync', async () => {
        const fixture = render();

        await fixture.whenStable();

        expect(resumeButtonAnywhere(fixture)).toBeNull();
      });

      it.each<GameStatus>(['COMPLETED', 'IN_ERROR'])('is absent when the game is %s', async status => {
        const fixture = render();

        gameIsAt(status);
        await fixture.whenStable();

        expect(resumeButtonAnywhere(fixture)).toBeNull();
      });

      it('is absent while the application is disconnected, and back afterwards', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        disconnected.set(true);
        await fixture.whenStable();
        expect(resumeButtonAnywhere(fixture)).toBeNull();

        disconnected.set(false);
        await fixture.whenStable();

        expect(resumeButtonAnywhere(fixture)).not.toBeNull();
      });

      it('is absent while the list of buzzers has never been received', async () => {
        const fixture = render();
        TestBed.inject(GameStateService).state.update(state => ({ ...state, status: 'OPEN' }));
        await fixture.whenStable();

        expect(resumeButtonAnywhere(fixture)).toBeNull();
      });
    });

    it('appears when a game starts and follows its status in real time', async () => {
      const fixture = render();
      gameIsAt('PENDING');
      await fixture.whenStable();
      expect(textOf(fixture, 'active-game-status')).toBe('En attente');

      gameIsAt('OPEN');
      await fixture.whenStable();
      expect(textOf(fixture, 'active-game-status')).toBe('En cours');
    });

    it('disappears when the game completes', async () => {
      const fixture = render();
      gameIsAt('OPEN');
      await fixture.whenStable();
      expect(bannerOf(fixture)).not.toBeNull();

      gameIsAt('COMPLETED');
      await fixture.whenStable();

      expect(bannerOf(fixture)).toBeNull();
    });

    it('goes away when the hub describes no game: the game is gone (US-ANG-008 CA-94)', async () => {
      const fixture = render();
      gameIsAt('OPEN');
      await fixture.whenStable();

      sync(['alice']);
      await fixture.whenStable();

      expect(bannerOf(fixture)).toBeNull();
    });

    describe('while the application is disconnected', () => {
      it('is absent although a game is being piloted', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        disconnected.set(true);
        await fixture.whenStable();

        expect(bannerOf(fixture)).toBeNull();
      });

      it('is back when the application is not disconnected anymore', async () => {
        const fixture = render();
        gameIsAt('OPEN');
        disconnected.set(true);
        await fixture.whenStable();

        disconnected.set(false);
        await fixture.whenStable();

        expect(bannerOf(fixture)).not.toBeNull();
      });
    });

    describe('while the list of buzzers has never been received', () => {
      it('is absent although a game is being piloted', async () => {
        const fixture = render();
        // Un `game_state_sync` complet porte toujours `connected_buzzers` : seule une écriture directe de `state` isole ce cas.
        TestBed.inject(GameStateService).state.update(state => ({ ...state, status: 'OPEN' }));
        await fixture.whenStable();

        expect(bannerOf(fixture)).toBeNull();
      });
    });
  });

  describe('the new game button', () => {
    const buttonOf = (fixture: ComponentFixture<Dashboard>) =>
      element(fixture).querySelector('[data-testid="new-game-button"]');

    it('is in the header of the page, next to the title, and reads "Nouvelle partie"', async () => {
      const fixture = render();

      await fixture.whenStable();

      const header = element(fixture).querySelector('[data-testid="dashboard-header"]');
      expect(header?.querySelector('[data-testid="dashboard"]')?.textContent).toBe('Tableau de bord');
      expect(header?.querySelector('[data-testid="new-game-button"]')?.textContent?.trim()).toBe('Nouvelle partie');
    });

    it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_OPEN', 'COMPLETED', 'IN_ERROR'])('is always there, even when the game is %s', async status => {
      const fixture = render();
      await fixture.whenStable();
      expect(buttonOf(fixture)).not.toBeNull();

      gameIsAt(status);
      await fixture.whenStable();

      expect(buttonOf(fixture)?.textContent?.trim()).toBe('Nouvelle partie');
    });

    // Aspect de la maquette (`.btn-new-game`, `.btn-new-game.disabled`) : `aria-disabled` et non `disabled`, le clic doit encore expliquer (CA-18).
    const lookOf = (fixture: ComponentFixture<Dashboard>) => {
      const button = buttonOf(fixture);
      return {
        tag: button?.tagName,
        primary: button?.classList.contains('btn-primary'),
        icon: button?.querySelector('lucide-icon svg')?.classList.value.match(/lucide-(plus|lock)/)?.[1],
        ariaDisabled: button?.getAttribute('aria-disabled'),
        title: button?.getAttribute('title'),
      };
    };
    const FREE = { tag: 'BUTTON', primary: true, icon: 'plus', ariaDisabled: null, title: null };
    const LOCKED = { tag: 'BUTTON', primary: true, icon: 'lock', ariaDisabled: 'true', title: 'Une partie est déjà en cours' };

    it('is the primary button with a plus when no game is known', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(lookOf(fixture)).toEqual(FREE);
    });

    it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
      'shows a padlock and says why when the game is %s', async status => {
        const fixture = render();

        gameIsAt(status);
        await fixture.whenStable();

        expect(lookOf(fixture)).toEqual(LOCKED);
      });

    it.each<GameStatus>(['COMPLETED', 'IN_ERROR'])('keeps its plus when the game is %s', async status => {
      const fixture = render();

      gameIsAt(status);
      await fixture.whenStable();

      expect(lookOf(fixture)).toEqual(FREE);
    });

    it('takes its plus back while the application is disconnected, the last known game being ignored (CA-29)', async () => {
      const fixture = render();
      gameIsAt('OPEN');
      await fixture.whenStable();

      disconnected.set(true);
      await fixture.whenStable();

      expect(lookOf(fixture)).toEqual(FREE);
    });

    const clickNewGame = async (fixture: ComponentFixture<Dashboard>) => {
      (element(fixture).querySelector('[data-testid="new-game-button"]') as HTMLButtonElement).click();
      await fixture.whenStable();
    };
    const syncGame = (fixture: ComponentFixture<Dashboard>, status: GameStatus) => {
      gameIsAt(status);
      return fixture.whenStable();
    };

    it('leads to /games/new when no game is known', async () => {
      const fixture = render();
      await fixture.whenStable();

      await clickNewGame(fixture);

      expect(TestBed.inject(Router).url).toBe('/games/new');
    });

    it('warns with a toast "Une partie est déjà en cours" when a game is being piloted', async () => {
      const fixture = render();
      await syncGame(fixture, 'OPEN');

      await clickNewGame(fixture);

      const notifications = TestBed.inject(ToastService).notifications();
      expect(notifications.map(({ message, type }) => ({ message, type }))).toEqual([
        { message: 'Une partie est déjà en cours', type: 'warning' },
      ]);
    });

    it('does not navigate when a game is being piloted', async () => {
      const fixture = render();
      await syncGame(fixture, 'OPEN');

      await clickNewGame(fixture);

      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('shows no toast when no game is being piloted', async () => {
      const fixture = render();
      await fixture.whenStable();

      await clickNewGame(fixture);

      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
    });

    it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
      'warns and does not navigate when the game is %s', async status => {
        const fixture = render();
        await syncGame(fixture, status);

        await clickNewGame(fixture);

        expect(TestBed.inject(ToastService).notifications().map(n => n.message)).toEqual(['Une partie est déjà en cours']);
        expect(TestBed.inject(Router).url).toBe('/');
      });

    it.each<GameStatus>(['COMPLETED', 'IN_ERROR'])('leads to /games/new without a toast when the game is %s', async status => {
      const fixture = render();
      await syncGame(fixture, status);

      await clickNewGame(fixture);

      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/games/new');
    });

    it('makes the toast disappear after 4 seconds', async () => {
      const fixture = render();
      await syncGame(fixture, 'OPEN');

      await clickNewGame(fixture);

      expect(timer.schedule).toHaveBeenCalledTimes(1);
      const [dismiss, delay] = timer.schedule.mock.calls[0];
      expect(delay).toBe(4000);
      dismiss();
      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
    });

    it('leads to /games/new again once the game completes', async () => {
      const fixture = render();
      await syncGame(fixture, 'OPEN');
      await syncGame(fixture, 'COMPLETED');

      await clickNewGame(fixture);

      expect(TestBed.inject(Router).url).toBe('/games/new');
    });

    describe('while the application is disconnected', () => {
      it('is still there, whatever the game', async () => {
        const fixture = render();
        await syncGame(fixture, 'OPEN');

        disconnected.set(true);
        await fixture.whenStable();

        expect(buttonOf(fixture)?.textContent?.trim()).toBe('Nouvelle partie');
      });

      it.each<GameStatus>(['PENDING', 'OPEN', 'QUESTION_CLOSED'])(
        'leads to /games/new without a toast although the last known game is %s', async status => {
          const fixture = render();
          await syncGame(fixture, status);
          disconnected.set(true);
          await fixture.whenStable();

          await clickNewGame(fixture);

          expect(TestBed.inject(ToastService).notifications()).toEqual([]);
          expect(TestBed.inject(Router).url).toBe('/games/new');
        });

      it('warns again once the application is no longer disconnected', async () => {
        const fixture = render();
        await syncGame(fixture, 'OPEN');
        disconnected.set(true);
        await fixture.whenStable();
        disconnected.set(false);
        await fixture.whenStable();

        await clickNewGame(fixture);

        expect(TestBed.inject(ToastService).notifications().map(n => n.message)).toEqual(['Une partie est déjà en cours']);
        expect(TestBed.inject(Router).url).toBe('/');
      });
    });
  });
});
