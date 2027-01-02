import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { ErrorService } from '../error/error.service';
import { ToastService } from '../toast/toast.service';
import { WebSocketService } from '../websocket/websocket.service';
import { SERVER_ADDRESS } from '../websocket/websocket.providers';
import { APP_VERSION } from './app-version';
import { TopBar } from './top-bar';

@Component({ template: '' })
class BlankPage {}

type Bar = {
  connected: ReturnType<typeof signal<boolean>>;
  reconnecting: ReturnType<typeof signal<boolean>>;
  disconnected: ReturnType<typeof signal<boolean>>;
};

describe('TopBar', () => {
  let connected: ReturnType<typeof signal<boolean>>;
  let reconnecting: ReturnType<typeof signal<boolean>>;
  let disconnected: ReturnType<typeof signal<boolean>>;

  const render = (address = 'localhost:3000', initiallyConnected = false) => {
    connected = signal(initiallyConnected);
    reconnecting = signal(false);
    disconnected = signal(false);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: WebSocketService,
          useValue: {
            isConnected: connected.asReadonly(),
            isReconnecting: reconnecting.asReadonly(),
            isDisconnected: disconnected.asReadonly(),
          },
        },
        { provide: SERVER_ADDRESS, useValue: address },
        { provide: APP_VERSION, useValue: '0.1.0' },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'dashboard', component: BlankPage, data: { breadcrumb: ['Tableau de bord'] } },
          { path: 'playground', component: BlankPage },
          { path: 'content', children: [{ path: 'questions/new', component: BlankPage, data: { breadcrumb: ['Questions', 'Nouvelle question'] } }] },
        ]),
      ],
    });
    return TestBed.createComponent(TopBar);
  };

  const element = (fixture: ComponentFixture<TopBar>) => fixture.nativeElement as HTMLElement;
  const part = (fixture: ComponentFixture<TopBar>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`);
  const textOf = (fixture: ComponentFixture<TopBar>, testId: string) => part(fixture, testId)?.textContent?.trim();
  const stateOf = (fixture: ComponentFixture<TopBar>) => part(fixture, 'connection-status')?.getAttribute('data-state');

  describe('the breadcrumb', () => {
    const itemsOf = (fixture: ComponentFixture<TopBar>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="breadcrumb-item"]')).map(item => item.textContent?.trim());

    it('shows "Accueil" then the trail of the current page', async () => {
      const fixture = render();

      await TestBed.inject(Router).navigateByUrl('/dashboard');
      await fixture.whenStable();

      expect(itemsOf(fixture)).toEqual(['Accueil', 'Tableau de bord']);
    });

    it('reads the trail of the deepest route, a section then a page', async () => {
      const fixture = render();

      await TestBed.inject(Router).navigateByUrl('/content/questions/new');
      await fixture.whenStable();

      expect(itemsOf(fixture)).toEqual(['Accueil', 'Questions', 'Nouvelle question']);
    });

    it('separates the items by "/", with no separator before the first or after the last', async () => {
      const fixture = render();

      await TestBed.inject(Router).navigateByUrl('/content/questions/new');
      await fixture.whenStable();

      // L'espace autour de « / » est l'écart de la mise en page (gap), pas du texte.
      const trail = element(fixture).querySelector('[data-testid="breadcrumb"]');
      expect(Array.from(trail?.children ?? []).map(child => [child.getAttribute('data-testid'), child.textContent?.trim()])).toEqual([
        ['breadcrumb-item', 'Accueil'],
        ['breadcrumb-separator', '/'],
        ['breadcrumb-item', 'Questions'],
        ['breadcrumb-separator', '/'],
        ['breadcrumb-item', 'Nouvelle question'],
      ]);
    });

    it('shows "Accueil" alone on a page that carries no trail', async () => {
      const fixture = render();

      await TestBed.inject(Router).navigateByUrl('/playground');
      await fixture.whenStable();

      expect(itemsOf(fixture)).toEqual(['Accueil']);
    });

    it('marks the last item, and it alone, as the current page', async () => {
      const fixture = render();

      await TestBed.inject(Router).navigateByUrl('/content/questions/new');
      await fixture.whenStable();

      const items = Array.from(element(fixture).querySelectorAll('[data-testid="breadcrumb-item"]'));
      expect(items.map(item => item.classList.contains('current'))).toEqual([false, false, true]);
    });

    it('is text only: no link, no href, no button, nothing to click or to focus', async () => {
      const fixture = render();

      await TestBed.inject(Router).navigateByUrl('/content/questions/new');
      await fixture.whenStable();

      const trail = element(fixture).querySelector('[data-testid="breadcrumb"]') as HTMLElement;
      expect(trail.querySelectorAll('[data-testid="breadcrumb-item"]').length).toBe(3);
      expect(trail.querySelector('a, [href], button, [role="link"], [role="button"], [tabindex], [title]')).toBeNull();
    });

    it('follows each navigation, from one page to another and back', async () => {
      const fixture = render();
      const router = TestBed.inject(Router);

      await router.navigateByUrl('/dashboard');
      await router.navigateByUrl('/content/questions/new');
      await fixture.whenStable();
      const onTheSecondPage = itemsOf(fixture);
      await router.navigateByUrl('/dashboard');
      await fixture.whenStable();

      expect([onTheSecondPage, itemsOf(fixture)]).toEqual([['Accueil', 'Questions', 'Nouvelle question'], ['Accueil', 'Tableau de bord']]);
    });
  });

  describe('when the session is authenticated', () => {
    it('shows the green "Connecté" indicator', async () => {
      const fixture = render();
      connected.set(true);

      await fixture.whenStable();

      expect(textOf(fixture, 'connection-label')).toBe('Connecté');
      expect(stateOf(fixture)).toBe('connected');
    });

    it('shows the server address next to the indicator', async () => {
      const fixture = render('localhost:3000');
      connected.set(true);

      await fixture.whenStable();

      expect(textOf(fixture, 'server-address')).toBe('localhost:3000');
    });
  });

  // jsdom ne fait aucune mise en page et ne résout pas `var()` : seules les valeurs écrites en clair se lisent ici, le reste se juge à la capture.
  describe('the style of the mockup (docs/quiz-buzzer-shell.html)', () => {
    const styleOf = (fixture: ComponentFixture<TopBar>, selector: string) =>
      getComputedStyle(element(fixture).querySelector(selector) as HTMLElement);

    // Hauteur : voir le test de la hauteur minimale ci-dessous ; 52 px mesurés à la capture.
    it('lays the bar out on one line: 24 px on each side, 16 px between the breadcrumb and the pill', async () => {
      const fixture = render();

      await fixture.whenStable();

      const bar = styleOf(fixture, '.top-bar');
      expect([bar.display, bar.alignItems, bar.padding, bar.gap, bar.flexShrink]).toEqual(['flex', 'center', '0px 24px', '16px', '0']);
    });

    // Choix d'Olivier (#270) : 52 px au minimum ; une adresse brute longue passe à la ligne et la barre grandit (#83).
    it('has a minimum height, never a fixed one, so that a long address can wrap inside the bar', async () => {
      const fixture = render();

      await fixture.whenStable();

      // getComputedStyle rend `auto` pour toute valeur en `var()` : on lit la règle écrite, telle quelle.
      const rules = Array.from(document.styleSheets).flatMap(sheet => Array.from(sheet.cssRules));
      const bar = rules.find(rule => rule instanceof CSSStyleRule && /^\.top-bar(\[|$)/.test(rule.selectorText)) as CSSStyleRule;
      expect([bar.style.getPropertyValue('height'), bar.style.getPropertyValue('min-height')]).toEqual(['', 'var(--topbar-height)']);
    });

    it('gives the breadcrumb the free width, in 13 px, 8 px between its parts', async () => {
      const fixture = render();

      await TestBed.inject(Router).navigateByUrl('/content/questions/new');
      await fixture.whenStable();

      const trail = styleOf(fixture, '.topbar-breadcrumb');
      expect([trail.display, trail.alignItems, trail.gap, trail.fontSize, trail.flexGrow, trail.minWidth]).toEqual(['flex', 'center', '8px', '13px', '1', '0px']);
      expect(styleOf(fixture, '.topbar-breadcrumb-item.current').fontWeight).toBe('500');
      expect(styleOf(fixture, '.topbar-breadcrumb-sep').opacity).toBe('0.4');
    });
  });

  describe('the pill', () => {
    it('puts a dot before the server address, as before the version', async () => {
      const fixture = render('localhost:3000');
      connected.set(true);

      await fixture.whenStable();

      const pill = part(fixture, 'connection-status') as HTMLElement;
      expect(Array.from(pill.children).map(child => child.textContent?.trim())).toEqual(['', 'Connecté', '· localhost:3000', '· app v0.1.0']);
      expect(textOf(fixture, 'server-address')).toBe('localhost:3000');
    });
  });

  describe('while the socket is being opened or reopened', () => {
    it('shows the orange "Reconnexion…" indicator', async () => {
      const fixture = render();
      reconnecting.set(true);

      await fixture.whenStable();

      expect(textOf(fixture, 'connection-label')).toBe('Reconnexion…');
      expect(stateOf(fixture)).toBe('reconnecting');
    });

    it('shows the server address next to the indicator', async () => {
      const fixture = render('192.168.1.10:3000');
      reconnecting.set(true);

      await fixture.whenStable();

      expect(textOf(fixture, 'server-address')).toBe('192.168.1.10:3000');
    });

    it('stays orange, with no time limit, while no auth_success comes', async () => {
      vi.useFakeTimers();
      try {
        const fixture = render();
        reconnecting.set(true);
        fixture.detectChanges();

        await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
        fixture.detectChanges();

        expect(stateOf(fixture)).toBe('reconnecting');
        expect(textOf(fixture, 'connection-label')).toBe('Reconnexion…');
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('when the socket could not be opened', () => {
    it('shows the red "Déconnecté" indicator', async () => {
      const fixture = render();
      disconnected.set(true);

      await fixture.whenStable();

      expect(textOf(fixture, 'connection-label')).toBe('Déconnecté');
      expect(stateOf(fixture)).toBe('disconnected');
    });

    it('shows the server address next to the indicator', async () => {
      const fixture = render('h');
      disconnected.set(true);

      await fixture.whenStable();

      expect(textOf(fixture, 'server-address')).toBe('h');
    });

    it('shows the address as it is, without judging it', async () => {
      const fixture = render('not a url');
      disconnected.set(true);

      await fixture.whenStable();

      expect(textOf(fixture, 'server-address')).toBe('not a url');
    });

    it('is a label only: no button, no link, no tooltip, nothing to click', async () => {
      const fixture = render();
      disconnected.set(true);

      await fixture.whenStable();

      const bar = element(fixture);
      expect(bar.querySelector('button, a, [role="button"], [tabindex]')).toBeNull();
      expect(bar.querySelector('[title]')).toBeNull();
      expect(bar.querySelector('[data-testid="retry"]')).toBeNull();
    });
  });

  describe('when the state changes', () => {
    it('goes from orange to green, then to orange again, with the same address', async () => {
      const fixture = render('localhost:3000');
      reconnecting.set(true);
      await fixture.whenStable();
      expect(stateOf(fixture)).toBe('reconnecting');

      reconnecting.set(false);
      connected.set(true);
      await fixture.whenStable();
      expect(stateOf(fixture)).toBe('connected');
      expect(textOf(fixture, 'server-address')).toBe('localhost:3000');

      connected.set(false);
      reconnecting.set(true);
      await fixture.whenStable();
      expect(stateOf(fixture)).toBe('reconnecting');
      expect(textOf(fixture, 'server-address')).toBe('localhost:3000');
    });

    it('goes from orange to red, with the same address', async () => {
      const fixture = render('localhost:3000');
      reconnecting.set(true);
      await fixture.whenStable();

      reconnecting.set(false);
      disconnected.set(true);
      await fixture.whenStable();

      expect(stateOf(fixture)).toBe('disconnected');
      expect(textOf(fixture, 'server-address')).toBe('localhost:3000');
    });
  });

  describe('the app version', () => {
    it('is shown after the hub version, each one named', async () => {
      const fixture = render();
      fixture.detectChanges();
      TestBed.inject(HttpTestingController).expectOne('/api/v1/health').flush({ version: '1.0.0' });

      await fixture.whenStable();

      expect(textOf(fixture, 'app-version')).toBe('· app v0.1.0');
      const hubThenApp = (part(fixture, 'hub-version') as Node).compareDocumentPosition(part(fixture, 'app-version') as Node);
      expect(hubThenApp & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('is shown even when the hub gives no version', async () => {
      const fixture = render();
      fixture.detectChanges();
      TestBed.inject(HttpTestingController).expectOne('/api/v1/health').error(new ProgressEvent('error'));

      await fixture.whenStable();

      expect(part(fixture, 'hub-version')).toBeNull();
      expect(textOf(fixture, 'app-version')).toBe('· app v0.1.0');
    });
  });

  describe('the hub version', () => {
    const healthCalls = () => TestBed.inject(HttpTestingController).match('/api/v1/health');

    it('is asked of the hub once, when the top bar is created', () => {
      const fixture = render();
      fixture.detectChanges();

      const calls = healthCalls();

      expect(calls.length).toBe(1);
      expect(calls[0].request.method).toBe('GET');
    });

    it('is shown after the server address, separated by a dot, with a "v" stuck to the version', async () => {
      const fixture = render();
      fixture.detectChanges();
      healthCalls()[0].flush({ status: 'ok', uptime_seconds: 42, version: '1.0.0', timestamp: '2026-12-03T10:00:00.000Z' });

      await fixture.whenStable();

      expect(textOf(fixture, 'hub-version')).toBe('· hub v1.0.0');
      const addressThenVersion = (part(fixture, 'server-address') as Node).compareDocumentPosition(part(fixture, 'hub-version') as Node);
      expect(addressThenVersion & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('is not in the DOM until the hub has answered', async () => {
      const fixture = render();
      fixture.detectChanges();

      await fixture.whenStable();

      expect(part(fixture, 'hub-version')).toBeNull();
      healthCalls()[0].flush({ version: '1.0.0' });
    });

    it.each([
      ['Connecté', (bar: Bar) => bar.connected.set(true)],
      ['Reconnexion…', (bar: Bar) => bar.reconnecting.set(true)],
      ['Déconnecté', (bar: Bar) => bar.disconnected.set(true)],
    ])('stays visible, whatever the indicator: %s', async (_, setState) => {
      const fixture = render();
      fixture.detectChanges();
      healthCalls()[0].flush({ version: '1.0.0' });

      setState({ connected, reconnecting, disconnected });
      await fixture.whenStable();

      expect(textOf(fixture, 'hub-version')).toBe('· hub v1.0.0');
    });

    it('carries no title and no tooltip', async () => {
      const fixture = render();
      fixture.detectChanges();
      healthCalls()[0].flush({ version: '1.0.0' });

      await fixture.whenStable();

      expect(element(fixture).querySelector('[title]')).toBeNull();
      expect(part(fixture, 'hub-version')?.hasAttribute('title')).toBe(false);
    });

    describe('when it is unavailable', () => {
      const answers: [string, (req: TestRequest) => void][] = [
        ['a cut network', req => req.error(new ProgressEvent('error'))],
        ['a 404', req => req.flush({ error: 'NOT_FOUND' }, { status: 404, statusText: 'Not Found' })],
        ['a 401', req => req.flush({ error: 'UNAUTHORIZED' }, { status: 401, statusText: 'Unauthorized' })],
        ['a 500', req => req.flush({ error: 'INTERNAL_SERVER_ERROR' }, { status: 500, statusText: 'Server Error' })],
        ['an empty version', req => req.flush({ version: '' })],
        ['"unknown"', req => req.flush({ version: 'unknown' })],
        ['a version that is not a string', req => req.flush({ version: 1 })],
        ['no version', req => req.flush({ status: 'ok' })],
      ];

      it.each(answers)('shows nothing, no toast, no error page, after %s', async (_, answer) => {
        const fixture = render();
        fixture.detectChanges();
        const navigation = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

        answer(healthCalls()[0]);
        await fixture.whenStable();

        expect(part(fixture, 'hub-version')).toBeNull();
        expect(textOf(fixture, 'server-address')).toBe('localhost:3000');
        expect(TestBed.inject(ToastService).notifications()).toEqual([]);
        expect(TestBed.inject(ErrorService).currentError()).toBeNull();
        expect(navigation).not.toHaveBeenCalled();
      });

      it.each(answers)('keeps the last known version after %s on a return to "Connecté"', async (_, answer) => {
        const fixture = render('localhost:3000', true);
        fixture.detectChanges();
        healthCalls()[0].flush({ version: '1.0.0' });
        connected.set(false);
        await fixture.whenStable();
        connected.set(true);
        await fixture.whenStable();

        answer(healthCalls()[0]);
        await fixture.whenStable();

        expect(textOf(fixture, 'hub-version')).toBe('· hub v1.0.0');
      });
    });

    describe('when the top bar is created again, as after a return from /error', () => {
      const recreate = async (first: ComponentFixture<TopBar>) => {
        first.destroy();
        const second = TestBed.createComponent(TopBar);
        second.detectChanges();
        await second.whenStable();
        return second;
      };

      it('asks the hub again, and shows the known version while the new call is waiting', async () => {
        const first = render();
        first.detectChanges();
        healthCalls()[0].flush({ version: '1.0.0' });

        const second = await recreate(first);

        expect(textOf(second, 'hub-version')).toBe('· hub v1.0.0');
        expect(healthCalls().length).toBe(1);
      });

      it('keeps showing the known version when the new call fails', async () => {
        const first = render();
        first.detectChanges();
        healthCalls()[0].flush({ version: '1.0.0' });
        const second = await recreate(first);

        healthCalls()[0].flush(null, { status: 503, statusText: 'Unavailable' });
        await second.whenStable();

        expect(textOf(second, 'hub-version')).toBe('· hub v1.0.0');
      });

      it('shows the new version when the hub has been restarted with another one', async () => {
        const first = render();
        first.detectChanges();
        healthCalls()[0].flush({ version: '1.0.0' });
        const second = await recreate(first);

        healthCalls()[0].flush({ version: '1.1.0' });
        await second.whenStable();

        expect(textOf(second, 'hub-version')).toBe('· hub v1.1.0');
      });
    });
  });

  describe('the hub version after an outage', () => {
    const healthCalls = () => TestBed.inject(HttpTestingController).match('/api/v1/health');

    const dropsThenReturns = async (fixture: ComponentFixture<TopBar>) => {
      connected.set(false);
      reconnecting.set(true);
      await fixture.whenStable();
      const duringTheOutage = healthCalls().length;

      reconnecting.set(false);
      connected.set(true);
      await fixture.whenStable();
      return { duringTheOutage, onReturn: healthCalls().length };
    };

    it('is asked again once on the return to "Connecté", when the top bar was created already connected', async () => {
      const fixture = render('localhost:3000', true);
      fixture.detectChanges();
      expect(healthCalls().length).toBe(1);

      const calls = await dropsThenReturns(fixture);

      expect(calls).toEqual({ duringTheOutage: 0, onReturn: 1 });
    });

    it('is asked again on each of several returns, once each', async () => {
      const fixture = render('localhost:3000', true);
      fixture.detectChanges();
      healthCalls();

      const first = await dropsThenReturns(fixture);
      const second = await dropsThenReturns(fixture);

      expect([first, second]).toEqual([
        { duringTheOutage: 0, onReturn: 1 },
        { duringTheOutage: 0, onReturn: 1 },
      ]);
    });

    it('is not asked again on the first passage to "Connecté", already covered by the call of the creation', async () => {
      const fixture = render('localhost:3000', false);
      fixture.detectChanges();
      expect(healthCalls().length).toBe(1);

      reconnecting.set(false);
      connected.set(true);
      await fixture.whenStable();

      expect(healthCalls().length).toBe(0);
    });

    it('is asked again, once, on the return that follows a first passage and an outage', async () => {
      const fixture = render('localhost:3000', false);
      fixture.detectChanges();
      connected.set(true);
      await fixture.whenStable();
      healthCalls();

      const calls = await dropsThenReturns(fixture);

      expect(calls).toEqual({ duringTheOutage: 0, onReturn: 1 });
    });
  });
});
