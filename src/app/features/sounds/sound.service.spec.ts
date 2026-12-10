import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SoundService } from './sound.service';

describe('SoundService', () => {
  let service: SoundService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SoundService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('getAll (US-ANG-005 CA-1)', () => {
    it('GETs the asked page of jingles and gives the page of the hub as it is', () => {
      const page = {
        data: [{ id: 'sound-1', name: 'Générique', filename: 'generique.wav', url: '/uploads/sounds/sound-1.wav', created_at: '2026-12-01T10:00:00.000Z' }],
        page: 2,
        limit: 20,
        total: 21,
        total_pages: 2,
      };
      let result: unknown;
      service.getAll({ page: 2, limit: 20 }).subscribe(answer => result = answer);

      const req = httpMock.expectOne('/api/v1/sounds?page=2&limit=20');
      expect(req.request.method).toBe('GET');
      req.flush(page);

      expect(result).toEqual(page);
    });

    // Signature de la spec (`params?: { page?, limit? }`) : sans paramètre, le hub applique ses défauts (page 1, 20 par page).
    it('sends no paging parameter when none is given, nor the one that is left out', () => {
      service.getAll().subscribe();
      service.getAll({ limit: 100 }).subscribe();

      httpMock.expectOne(req => req.urlWithParams === '/api/v1/sounds').flush({ data: [], page: 1, limit: 20, total: 0, total_pages: 0 });
      httpMock.expectOne('/api/v1/sounds?limit=100').flush({ data: [], page: 1, limit: 100, total: 0, total_pages: 0 });
    });
  });
});
