import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ThemeService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('GETs a single theme, without a page, to count them', () => {
    service.count().subscribe();

    const req = httpMock.expectOne('/api/v1/themes?limit=1');
    expect(req.request.method).toBe('GET');
    req.flush({ data: [], page: 1, limit: 1, total: 0, total_pages: 0 });
  });

  it('gives the total counted by the hub, not the number of themes in the page', () => {
    let result: number | undefined;
    service.count().subscribe(total => result = total);

    httpMock.expectOne('/api/v1/themes?limit=1').flush({ data: [{ id: 'theme-1' }], page: 1, limit: 1, total: 12, total_pages: 12 });

    expect(result).toBe(12);
  });

  it('GETs the first page of 100 themes', () => {
    service.list().subscribe();

    const req = httpMock.expectOne('/api/v1/themes?page=1&limit=100');
    expect(req.request.method).toBe('GET');
    req.flush({ data: [], page: 1, limit: 100, total: 0, total_pages: 0 });
  });

  it('gives the themes with their id, name and dates, and the total counted by the hub', () => {
    let result: unknown;
    service.list().subscribe(list => result = list);

    httpMock.expectOne('/api/v1/themes?page=1&limit=100').flush({
      data: [
        { id: 'theme-1', name: 'Géographie', created_at: '2026-10-14T09:00:00.000Z', last_updated_at: null },
        { id: 'theme-2', name: 'Histoire', created_at: '2026-10-15T09:00:00.000Z', last_updated_at: '2026-11-05T10:00:00.000Z' },
      ],
      page: 1,
      limit: 100,
      total: 12,
      total_pages: 1,
    });

    expect(result).toEqual({
      themes: [
        { id: 'theme-1', name: 'Géographie', createdAt: '2026-10-14T09:00:00.000Z', lastUpdatedAt: null },
        { id: 'theme-2', name: 'Histoire', createdAt: '2026-10-15T09:00:00.000Z', lastUpdatedAt: '2026-11-05T10:00:00.000Z' },
      ],
      total: 12,
    });
  });
  describe('create (US-ANG-009 CA-7)', () => {
    const created = { id: 'theme-9', name: 'Gastronomie', created_at: '2026-12-18T09:00:00.000Z', last_updated_at: null };

    it('POSTs the name alone, and gives the theme the hub created', async () => {
      const result = service.create('Gastronomie');

      const req = httpMock.expectOne('/api/v1/themes');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ name: 'Gastronomie' });
      req.flush(created, { status: 201, statusText: 'Created' });

      expect(await result).toEqual({ id: 'theme-9', name: 'Gastronomie', createdAt: '2026-12-18T09:00:00.000Z', lastUpdatedAt: null });
    });

    it('fails with the refusal of the hub, for the dialog to read its code', async () => {
      const result = service.create('Gastronomie');

      httpMock.expectOne('/api/v1/themes').flush({ status: 409, error: 'THEME_ALREADY_EXISTS' }, { status: 409, statusText: 'Conflict' });

      await expect(result).rejects.toMatchObject({ status: 409, error: { error: 'THEME_ALREADY_EXISTS' } });
    });
  });

  describe('rename (US-ANG-009 CA-14)', () => {
    const renamed = { id: 'theme-1', name: 'Géographie du monde', created_at: '2026-10-14T09:00:00.000Z', last_updated_at: '2026-12-18T10:00:00.000Z' };

    it('PUTs the name alone to the theme, and gives the theme the hub updated', async () => {
      const result = service.rename('theme-1', 'Géographie du monde');

      const req = httpMock.expectOne('/api/v1/themes/theme-1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ name: 'Géographie du monde' });
      req.flush(renamed);

      expect(await result).toEqual({
        id: 'theme-1', name: 'Géographie du monde', createdAt: '2026-10-14T09:00:00.000Z', lastUpdatedAt: '2026-12-18T10:00:00.000Z'
      });
    });

    it('fails with the refusal of the hub, for the dialog to read its code', async () => {
      const result = service.rename('theme-1', 'Histoire');

      httpMock.expectOne('/api/v1/themes/theme-1').flush({ status: 409, error: 'THEME_ALREADY_EXISTS' }, { status: 409, statusText: 'Conflict' });

      await expect(result).rejects.toMatchObject({ status: 409, error: { error: 'THEME_ALREADY_EXISTS' } });
    });
  });

  describe('delete (US-ANG-009 CA-18)', () => {
    it('sends a DELETE to the theme, whose id is in the address, and resolves when the hub answers 204', async () => {
      const deleted = service.delete('theme-1');

      const req = httpMock.expectOne('/api/v1/themes/theme-1');
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await expect(deleted).resolves.toBeUndefined();
    });

    it('fails with the refusal of the hub, for the list to read its code (CA-19)', async () => {
      const deleted = service.delete('theme-1');

      httpMock.expectOne('/api/v1/themes/theme-1').flush(
        { status: 409, error: 'THEME_HAS_QUESTIONS' },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(deleted).rejects.toMatchObject({ status: 409, error: { error: 'THEME_HAS_QUESTIONS' } });
    });
  });

  describe('getById (the theme of the question in play, CA-53)', () => {
    it('GETs the theme by its id and gives its name, and nothing else: all the header of the piloting shows', () => {
      let result: unknown;
      service.getById('theme-1').subscribe(theme => result = theme);

      const req = httpMock.expectOne('/api/v1/themes/theme-1');
      expect(req.request.method).toBe('GET');
      req.flush({ id: 'theme-1', name: 'Géographie', created_at: '2026-10-14T12:00:00.000Z', last_updated_at: null });

      expect(result).toEqual({ name: 'Géographie' });
    });

    it('fails when the hub fails, so that the header shows no theme rather than a wrong one', () => {
      let failed = false;
      service.getById('theme-1').subscribe({ error: () => failed = true });

      httpMock.expectOne('/api/v1/themes/theme-1').flush('boom', { status: 404, statusText: 'Not Found' });

      expect(failed).toBe(true);
    });
  });
});
