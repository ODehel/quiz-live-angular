import { ApplicationInitStatus, ApplicationRef, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { appConfig } from './app.config';
import { ErrorService } from './core/error/error.service';
import { ErrorPage } from './core/error/error-page';
import { ThemeList } from './features/themes/theme-list';
import { QuestionList } from './features/questions/question-list';
import { Sidebar } from './core/layout/sidebar';
import { Lobby } from './features/lobby/lobby';
import { GameStateService } from './core/game-state/game-state.service';
import { flushNoLatestGame, flushStartup } from './app.config.test-helpers';
import { InertSocket } from './core/websocket/websocket.test-helpers';
import { SERVER_ADDRESS, WEB_SOCKET_CONSTRUCTOR } from './core/websocket/websocket.providers';
import { APP_VERSION } from './core/layout/app-version';
import { environment } from '../environments/environment';
import packageJson from '../../package.json';
import { Icon } from './shared/ui/icon/icon';
import { BuzzerAdd } from './features/buzzers/buzzer-add';
import { WEB_BLUETOOTH } from './core/bluetooth/web-bluetooth';

describe('appConfig', () => {
  let initStatus: ApplicationInitStatus;
  let httpMock: HttpTestingController;

  const startApplication = () => {
    initStatus = TestBed.inject(ApplicationInitStatus);
    httpMock = TestBed.inject(HttpTestingController);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        { provide: WEB_SOCKET_CONSTRUCTOR, useValue: InertSocket },
      ],
    });
  });

  it('holds the application start until the token request is answered', async () => {
    startApplication();
    const req = httpMock.expectOne('/api/v1/token');
    expect(initStatus.done).toBe(false);

    req.flush({ token: 'fake-jwt', expiresIn: 3600, tokenType: 'Bearer' });
    await flushNoLatestGame(httpMock);
    await initStatus.donePromise;

    expect(initStatus.done).toBe(true);
  });

  it('attaches the session token to the requests made once started', async () => {
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;

    TestBed.inject(HttpClient).get('/some-url').subscribe();

    const req = httpMock.expectOne('/some-url');
    expect(req.request.headers.get('Authorization')).toBe('Bearer fake-jwt');
    req.flush(null);
  });

  it('sends the token request itself without an Authorization header', () => {
    startApplication();
    const req = httpMock.expectOne('/api/v1/token');
    expect(req.request.headers.has('Authorization')).toBe(false);
  });

  it('lets the application start when the token request fails', async () => {
    startApplication();
    httpMock.expectOne('/api/v1/token')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    await initStatus.donePromise;

    expect(initStatus.done).toBe(true);
    expect(TestBed.inject(ErrorService).currentError()).toEqual({ variant: 'invalid-credentials' });
  });

  it('lets the application start when the server never answers', async () => {
    vi.useFakeTimers();
    try {
      startApplication();
      httpMock.expectOne('/api/v1/token');
      await vi.advanceTimersByTimeAsync(10_000);
      await initStatus.donePromise;

      expect(initStatus.done).toBe(true);
      expect(TestBed.inject(ErrorService).currentError()).toEqual({ variant: 'connection-lost' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('navigates to the error page when the token request fails', async () => {
    startApplication();
    httpMock.expectOne('/api/v1/token')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    await initStatus.donePromise;
    await TestBed.inject(ApplicationRef).whenStable();

    expect(TestBed.inject(Router).url).toBe('/error');
  });

  it('navigates to the error page when the server never answers', async () => {
    vi.useFakeTimers();
    try {
      startApplication();
      httpMock.expectOne('/api/v1/token');
      await vi.advanceTimersByTimeAsync(10_000);
      await initStatus.donePromise;
      await vi.runAllTimersAsync();
      await TestBed.inject(ApplicationRef).whenStable();

      expect(TestBed.inject(Router).url).toBe('/error');
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws the home icon on the error page button', async () => {
    startApplication();
    httpMock.expectOne('/api/v1/token')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    await initStatus.donePromise;

    const fixture = TestBed.createComponent(ErrorPage);
    await fixture.whenStable();

    const homeButton = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="home-button"]');
    expect(homeButton?.querySelector('svg')).not.toBeNull();
  });

  it('draws the icon of the session replaced error', async () => {
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;
    TestBed.inject(ErrorService).sessionReplaced();

    const fixture = TestBed.createComponent(ErrorPage);
    await fixture.whenStable();

    const mainIcon = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="main-icon"]');
    expect(mainIcon?.querySelector('svg')).not.toBeNull();
  });

  it('draws the refresh icon on the error page button when the session was replaced', async () => {
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;
    TestBed.inject(ErrorService).sessionReplaced();

    const fixture = TestBed.createComponent(ErrorPage);
    await fixture.whenStable();

    const button = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="home-button"]');
    expect(button?.querySelector('svg')).not.toBeNull();
  });

  it('draws the generic icon on the theme cards', async () => {
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;

    const fixture = TestBed.createComponent(ThemeList);
    httpMock.expectOne('/api/v1/themes?page=1&limit=100').flush({
      data: [{ id: 'theme-1', name: 'Géographie', created_at: '2026-10-14T09:00:00.000Z', last_updated_at: null }],
      page: 1,
      limit: 100,
      total: 1,
      total_pages: 1,
    });
    await fixture.whenStable();

    const card = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="theme-card"]');
    expect(card?.querySelector('svg')).not.toBeNull();
  });

  it('draws the type, duration, media, pencil and trash icons on the question cards', async () => {
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;

    const fixture = TestBed.createComponent(QuestionList);
    // La page demandée est lue par un effet : les requêtes partent à la première stabilisation.
    await fixture.whenStable();
    const question = { theme_id: 'theme-1', level: 3, time_limit: 30, points: 200, image_path: '/uploads/a.jpg', audio_path: '/uploads/a.mp3' };
    httpMock.expectOne('/api/v1/questions?page=1&limit=20').flush({
      data: [
        { ...question, id: 'question-1', title: 'Première', type: 'MCQ' },
        { ...question, id: 'question-2', title: 'Seconde', type: 'SPEED' },
      ],
      page: 1,
      limit: 20,
      total: 2,
      total_pages: 1,
    });
    httpMock.expectOne('/api/v1/themes?page=1&limit=100').flush({ data: [], page: 1, limit: 100, total: 0, total_pages: 0 });
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const iconsOf = (testId: string) => Array.from(root.querySelectorAll(`[data-testid="${testId}"]`))
      .map(element => element.querySelector('svg') instanceof SVGElement);
    expect(iconsOf('question-type')).toEqual([true, true]);
    expect(iconsOf('question-duration')).toEqual([true, true]);
    expect(iconsOf('question-image')).toEqual([true, true]);
    expect(iconsOf('question-audio')).toEqual([true, true]);
    expect(iconsOf('question-edit')).toEqual([true, true]);
    expect(iconsOf('question-delete')).toEqual([true, true]);
  });

  it('draws the plus icon on the new theme button and the cross in its dialog', async () => {
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;

    const fixture = TestBed.createComponent(ThemeList);
    httpMock.expectOne('/api/v1/themes?page=1&limit=100').flush({ data: [], page: 1, limit: 100, total: 0, total_pages: 0 });
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="new-theme"]');
    button?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const cross = document.querySelector('.cdk-dialog-container [data-testid="close"]');
    expect(button?.querySelector('svg')).toBeInstanceOf(SVGElement);
    expect(cross?.querySelector('svg')).toBeInstanceOf(SVGElement);
  });

  it('does not navigate when the token request succeeds', async () => {
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;
    await TestBed.inject(ApplicationRef).whenStable();

    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('US-ANG-013 CA-11: provides the address of the hub, not the one of the proxy the socket goes through', () => {
    expect(TestBed.inject(SERVER_ADDRESS)).toBe('localhost:3000');
    expect(environment.wsUrl).toBe('ws://localhost:4200/ws');
  });

  it('US-ANG-002 CA-42: provides the version of package.json, the one release-please raises', () => {
    expect(TestBed.inject(APP_VERSION)).toBe(packageJson.version);
  });

  // Les icônes de la sidebar, hors partie puis pendant une partie (cadenas, manette) : chacune est dessinée.
  const sidebarIcons = async () => {
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;
    const fixture = TestBed.createComponent(Sidebar);
    await fixture.whenStable();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('app-icon')).map(icon => icon.querySelector('svg') instanceof SVGElement);
  };

  it('draws every icon of the lobby', async () => {
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;
    TestBed.inject(GameStateService).initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }] });
    const fixture = TestBed.createComponent(Lobby);
    await fixture.whenStable();

    const icons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('app-icon')).map(icon => icon.querySelector('svg') instanceof SVGElement);
    expect(icons.length).toBeGreaterThan(0);
    expect(icons).toEqual(Array(icons.length).fill(true));
  });

  it('draws every icon of the sidebar out of a game', async () => {
    expect(await sidebarIcons()).toEqual(Array(9).fill(true));
  });

  it('draws every icon of the sidebar while a game is in progress', async () => {
    TestBed.overrideProvider(GameStateService, { useValue: { isPiloting: signal(true), status: signal('OPEN'), initFromGame: () => {} } });

    expect(await sidebarIcons()).toEqual(Array(13).fill(true));
  });

  it('draws every icon of the add a buzzer page, the account unfolded, in a browser without Bluetooth (US-ANG-012)', async () => {
    TestBed.overrideProvider(WEB_BLUETOOTH, { useValue: null });
    startApplication();
    await flushStartup(httpMock);
    await initStatus.donePromise;
    const fixture = TestBed.createComponent(BuzzerAdd);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="account-toggle"]')?.click();
    await fixture.whenStable();

    const icons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('app-icon')).map(icon => icon.querySelector('svg') instanceof SVGElement);
    expect(icons).toEqual(Array(5).fill(true));
  });

  describe('question form icons', () => {
    it.each(['layers', 'file-text', 'square-check-big'])('registers the %s icon the section headers draw', async (name) => {
      const fixture = TestBed.createComponent(Icon);
      fixture.componentRef.setInput('name', name);

      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('svg')).not.toBeNull();
    });
  });

  describe('toast icons', () => {
    it.each(['check-circle-2', 'info', 'alert-circle', 'x-circle'])('registers the %s icon the toasts draw', async (name) => {
      const fixture = TestBed.createComponent(Icon);
      fixture.componentRef.setInput('name', name);

      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('svg')).not.toBeNull();
    });
  });
});
