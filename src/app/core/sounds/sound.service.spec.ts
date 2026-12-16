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

  describe('upload (US-ANG-005 CA-6)', () => {
    const created = { id: 'sound-9', name: 'Générique', filename: 'sound-9.wav', url: '/uploads/sounds/sound-9.wav', created_at: '2026-12-10T10:00:00.000Z' };

    it('POSTs the name and the file as multipart/form-data and gives the jingle created by the hub', async () => {
      const file = new File(['RIFF'], 'generique.wav', { type: 'audio/wav' });

      const result = service.upload('Générique', file);

      const req = httpMock.expectOne('/api/v1/sounds');
      expect(req.request.method).toBe('POST');
      const body = req.request.body as FormData;
      expect(body.get('name')).toBe('Générique');
      const sent = body.get('file') as File;
      expect(sent.name).toBe('generique.wav');
      expect(await sent.text()).toBe('RIFF');
      req.flush(created, { status: 201, statusText: 'Created' });
      expect(await result).toEqual(created);
    });

    // #225 : le hub n'accepte que `audio/wav` ; un wav déclaré autrement par le navigateur (Windows, type vide) serait refusé en 400.
    it.each(['audio/x-wav', 'audio/wave', ''])('sends the file typed audio/wav when the browser declares it "%s", with its name and content', async (type) => {
      void service.upload('Générique', new File(['RIFF'], 'generique.wav', { type }));

      const req = httpMock.expectOne('/api/v1/sounds');
      const sent = (req.request.body as FormData).get('file') as File;
      expect({ type: sent.type, name: sent.name, content: await sent.text() }).toEqual({ type: 'audio/wav', name: 'generique.wav', content: 'RIFF' });
      req.flush(created, { status: 201, statusText: 'Created' });
    });

    // Le dialogue lit le code du refus (CA-7, CA-8) : la promesse est rejetée avec la réponse du hub, telle quelle.
    it('rejects with the refusal of the hub, as it is', async () => {
      const result = service.upload('Générique', new File(['RIFF'], 'generique.wav', { type: 'audio/wav' }));

      httpMock.expectOne('/api/v1/sounds').flush(
        { status: 409, error: 'SOUND_ALREADY_EXISTS', message: 'A sound with this name already exists.' },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(result).rejects.toMatchObject({ status: 409, error: { error: 'SOUND_ALREADY_EXISTS' } });
    });
  });

  describe('delete (US-ANG-005 CA-10)', () => {
    it('sends a DELETE to the jingle, whose id is in the address, and resolves when the hub answers 204', async () => {
      const deleted = service.delete('sound-1');

      const req = httpMock.expectOne('/api/v1/sounds/sound-1');
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await expect(deleted).resolves.toBeUndefined();
    });

    // La liste dit l'échec (constat reporté d'office) : la promesse est rejetée avec la réponse du hub, telle quelle.
    it('rejects with the refusal of the hub, as it is', async () => {
      const deleted = service.delete('sound-1');

      httpMock.expectOne('/api/v1/sounds/sound-1').flush(
        { status: 404, error: 'NOT_FOUND', message: 'The requested sound was not found.' },
        { status: 404, statusText: 'Not Found' },
      );

      await expect(deleted).rejects.toMatchObject({ status: 404, error: { error: 'NOT_FOUND' } });
    });
  });
});
