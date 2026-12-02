import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { AuthService } from '../authentication/auth.service';
import { authInterceptor } from '../authentication/auth.interceptor';
import { HealthService } from './health.service';

describe('HealthService', () => {
  let service: HealthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(HealthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('GETs /api/v1/health and keeps the version the hub reports', () => {
    service.refresh();

    const req = httpMock.expectOne('/api/v1/health');
    expect(req.request.method).toBe('GET');
    req.flush({ status: 'ok', uptime_seconds: 42, version: '1.0.0', timestamp: '2026-12-03T10:00:00.000Z' });

    expect(service.hubVersion()).toBe('1.0.0');
  });

  describe('when the hub gives no usable version', () => {
    it.each([
      ['an empty string', ''],
      ['"unknown", the fallback of the hub', 'unknown'],
      ['a number', 1],
      ['null', null],
      ['a boolean', true],
      ['an object', { major: 1 }],
    ])('keeps no version when `version` is %s', (_, version) => {
      service.refresh();

      httpMock.expectOne('/api/v1/health').flush({ status: 'ok', version });

      expect(service.hubVersion()).toBeNull();
    });

    it.each([
      ['no `version` field', { status: 'ok' }],
      ['an array', ['1.0.0']],
      ['null', null],
      ['a number', 7],
      ['a plain text', 'not json'],
    ])('keeps no version when the body is %s', (_, body) => {
      service.refresh();

      httpMock.expectOne('/api/v1/health').flush(body);

      expect(service.hubVersion()).toBeNull();
    });

    it.each([404, 400, 401, 500, 503])('keeps no version, and raises nothing, when the hub answers %s', status => {
      service.refresh();

      httpMock.expectOne('/api/v1/health').flush({ error: 'NOT_FOUND' }, { status, statusText: 'Error' });

      expect(service.hubVersion()).toBeNull();
    });

    it('keeps no version, and raises nothing, when the network is cut', () => {
      service.refresh();

      httpMock.expectOne('/api/v1/health').error(new ProgressEvent('error'));

      expect(service.hubVersion()).toBeNull();
    });
  });

  describe('the last known version', () => {
    it('is not known before the first answer', () => {
      service.refresh();

      expect(service.hubVersion()).toBeNull();

      httpMock.expectOne('/api/v1/health').flush({ version: '1.0.0' });
    });

    it('is replaced by the version of a later answer', () => {
      service.refresh();
      httpMock.expectOne('/api/v1/health').flush({ version: '1.0.0' });

      service.refresh();
      httpMock.expectOne('/api/v1/health').flush({ version: '1.1.0' });

      expect(service.hubVersion()).toBe('1.1.0');
    });

    it('stays displayed while a later call is waiting for its answer', () => {
      service.refresh();
      httpMock.expectOne('/api/v1/health').flush({ version: '1.0.0' });

      service.refresh();

      expect(service.hubVersion()).toBe('1.0.0');
      httpMock.expectOne('/api/v1/health').flush({ version: '1.0.0' });
    });

    it.each([
      ['a failed call', (req: TestRequest) => req.flush(null, { status: 503, statusText: 'Unavailable' })],
      ['a cut network', (req: TestRequest) => req.error(new ProgressEvent('error'))],
      ['an unusable version', (req: TestRequest) => req.flush({ version: 'unknown' })],
      ['an empty version', (req: TestRequest) => req.flush({ version: '' })],
    ])('stays displayed after %s', (_, answer) => {
      service.refresh();
      httpMock.expectOne('/api/v1/health').flush({ version: '1.0.0' });

      service.refresh();
      answer(httpMock.expectOne('/api/v1/health'));

      expect(service.hubVersion()).toBe('1.0.0');
    });
  });
});

describe('HealthService behind the session interceptor', () => {
  // L'intercepteur n'a pas de liste d'URL publiques : le hub ignore l'en-tête sur cette route (US-020).
  it('sends the Bearer token, like any other call, since the hub ignores it on this public route', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { getToken: () => 'session-token' } },
      ],
    });
    const httpMock = TestBed.inject(HttpTestingController);

    TestBed.inject(HealthService).refresh();

    const req = httpMock.expectOne('/api/v1/health');
    expect(req.request.headers.get('Authorization')).toBe('Bearer session-token');
    req.flush({ version: '1.0.0' });
    httpMock.verify();
  });
});
