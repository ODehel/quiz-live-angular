import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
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
});
