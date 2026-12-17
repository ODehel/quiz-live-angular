import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let httpClient: HttpClient;
  let httpMock: HttpTestingController;
  let currentToken: string | null;

  beforeEach(() => {
    currentToken = 'fake-jwt';
    const fakeAuthService = { getToken: () => currentToken };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: fakeAuthService }
      ]
    });
    httpClient = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('adds the Authorization header when a token is present', () => {
    httpClient.get('/some-url').subscribe();

    const req = httpMock.expectOne('/some-url');
    expect(req.request.headers.get('Authorization')).toBe('Bearer fake-jwt');

    req.flush(null);
  });

  it('leaves the request untouched when there is no token', () => {
    currentToken = null;

    httpClient.get('/some-url').subscribe();

    const req = httpMock.expectOne('/some-url');
    expect(req.request.headers.has('Authorization')).toBe(false);

    req.flush(null);
  });

  it('adds the Authorization header to an absolute URL of the application origin', () => {
    const url = `${window.location.origin}/api/v1/themes`;

    httpClient.get(url).subscribe();

    const req = httpMock.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer fake-jwt');

    req.flush(null);
  });

  it('does not send the token to another origin', () => {
    httpClient.get('https://third-party.example/api').subscribe();

    const req = httpMock.expectOne('https://third-party.example/api');
    expect(req.request.headers.has('Authorization')).toBe(false);

    req.flush(null);
  });

  it('does not send the token to a protocol-relative URL of another origin', () => {
    httpClient.get('//third-party.example/api').subscribe();

    const req = httpMock.expectOne('//third-party.example/api');
    expect(req.request.headers.has('Authorization')).toBe(false);

    req.flush(null);
  });

  it('does not send the token when the URL cannot be read', () => {
    httpClient.get('http://').subscribe();

    const req = httpMock.expectOne('http://');
    expect(req.request.headers.has('Authorization')).toBe(false);

    req.flush(null);
  });

  it('does not send the token to the same host on another port', () => {
    const url = `${window.location.protocol}//${window.location.hostname}:1/api`;

    httpClient.get(url).subscribe();

    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);

    req.flush(null);
  });
});
