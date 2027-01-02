import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { QuizService } from './quiz.service';

describe('QuizService', () => {
  let service: QuizService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(QuizService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('list', () => {
    it('GETs the quizzes with a limit of 100, without a page', () => {
      service.list().subscribe();

      const req = httpMock.expectOne('/api/v1/quizzes?limit=100');
      expect(req.request.method).toBe('GET');
      req.flush({ data: [], page: 1, limit: 100, total: 0, total_pages: 0 });
    });

    it('gives the id and the name of each quiz, in the order of the hub', () => {
      let result: unknown;
      service.list().subscribe(quizzes => result = quizzes);

      httpMock.expectOne('/api/v1/quizzes?limit=100').flush({
        data: [
          { id: 'quiz-2', name: 'Cinéma', created_at: '2026-11-02T10:00:00.000Z', last_updated_at: null, question_summary: { total: 10, by_level: {} } },
          { id: 'quiz-1', name: 'Géographie', created_at: '2026-11-01T10:00:00.000Z', last_updated_at: null, question_summary: { total: 12, by_level: {} } },
        ],
        page: 1,
        limit: 100,
        total: 2,
        total_pages: 1,
      });

      expect(result).toEqual([
        { id: 'quiz-2', name: 'Cinéma' },
        { id: 'quiz-1', name: 'Géographie' },
      ]);
    });

    it('fails when the hub fails, so that the page can tell an unknown list from an empty one', () => {
      let failed = false;
      service.list().subscribe({ error: () => failed = true });

      httpMock.expectOne('/api/v1/quizzes?limit=100').flush('boom', { status: 500, statusText: 'Server Error' });

      expect(failed).toBe(true);
    });
  });

  describe('getAll', () => {
    const quiz = {
      id: 'quiz-1',
      name: 'Géographie',
      created_at: '2026-11-01T10:00:00.000Z',
      last_updated_at: null,
      question_summary: { total: 12 },
    };

    it('GETs the requested page of quizzes with the requested limit', () => {
      service.getAll({ page: 2, limit: 20 }).subscribe();

      const req = httpMock.expectOne('/api/v1/quizzes?page=2&limit=20');
      expect(req.request.method).toBe('GET');
      req.flush({ data: [], page: 2, limit: 20, total: 0, total_pages: 0 });
    });

    it('asks for the quizzes whose name contains the text (US-ANG-004 CA-5)', () => {
      service.getAll({ page: 1, limit: 20, name: 'Géo' }).subscribe();

      const req = httpMock.expectOne(r => r.url === '/api/v1/quizzes');
      expect(req.request.params.get('name')).toBe('Géo');
      expect(req.request.params.get('page')).toBe('1');
      req.flush({ data: [], page: 1, limit: 20, total: 0, total_pages: 0 });
    });

    it('sends no name when there is none or it is empty (US-ANG-004 CA-6)', () => {
      service.getAll({ page: 1, limit: 20, name: '' }).subscribe();

      const req = httpMock.expectOne('/api/v1/quizzes?page=1&limit=20');
      expect(req.request.params.has('name')).toBe(false);
      req.flush({ data: [], page: 1, limit: 20, total: 0, total_pages: 0 });
    });

    it('gives the page of the hub as it is', () => {
      let result: unknown;
      service.getAll({ page: 1, limit: 20 }).subscribe(page => result = page);
      const body = { data: [quiz], page: 1, limit: 20, total: 41, total_pages: 3 };

      httpMock.expectOne('/api/v1/quizzes?page=1&limit=20').flush(body);

      expect(result).toEqual(body);
    });

    it('fails when the hub fails, so that the page can tell an unknown list from an empty one', () => {
      let failed = false;
      service.getAll({ page: 1, limit: 20 }).subscribe({ error: () => failed = true });

      httpMock.expectOne('/api/v1/quizzes?page=1&limit=20').flush('boom', { status: 500, statusText: 'Server Error' });

      expect(failed).toBe(true);
    });
  });

  describe('count', () => {
    it('reads the total of the hub from a page of a single quiz', () => {
      let result: unknown;
      service.count().subscribe(total => result = total);

      httpMock.expectOne('/api/v1/quizzes?page=1&limit=1').flush({ data: [], page: 1, limit: 1, total: 8, total_pages: 8 });

      expect(result).toBe(8);
    });
  });

  describe('getById', () => {
    it('GETs the quiz by its id', () => {
      service.getById('quiz-1').subscribe();

      const req = httpMock.expectOne('/api/v1/quizzes/quiz-1');
      expect(req.request.method).toBe('GET');
      req.flush({ id: 'quiz-1', name: 'Géographie', question_ids: [], created_at: '2026-11-01T10:00:00.000Z', last_updated_at: null });
    });

    it('gives the name and the ids of the questions, in the order of the quiz, and nothing else (decision #92: their number is the total; CA-2: the name fills the form)', () => {
      let result: unknown;
      service.getById('quiz-1').subscribe(quiz => result = quiz);

      httpMock.expectOne('/api/v1/quizzes/quiz-1').flush({
        id: 'quiz-1',
        name: 'Géographie',
        question_ids: ['question-3', 'question-1', 'question-2'],
        created_at: '2026-11-01T10:00:00.000Z',
        last_updated_at: null,
      });

      expect(result).toEqual({ name: 'Géographie', question_ids: ['question-3', 'question-1', 'question-2'] });
    });

    it('fails when the hub fails, so that the screen can tell an unknown total from a total of zero', () => {
      let failed = false;
      service.getById('quiz-1').subscribe({ error: () => failed = true });

      httpMock.expectOne('/api/v1/quizzes/quiz-1').flush('boom', { status: 404, statusText: 'Not Found' });

      expect(failed).toBe(true);
    });
  });

  describe('create', () => {
    const quiz = { name: 'Soirée famille', question_ids: ['question-3', 'question-1', 'question-2'] };

    it('POSTs the name and the ids of the questions, in order, and nothing else (CA-16)', async () => {
      const created = service.create(quiz);

      const req = httpMock.expectOne('/api/v1/quizzes');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(quiz);
      req.flush({ id: 'quiz-9' }, { status: 201, statusText: 'Created' });
      await expect(created).resolves.toBeUndefined();
    });

    it('rejects with the refusal of the hub, so the form can read its code (CA-17)', async () => {
      const created = service.create(quiz);

      httpMock.expectOne('/api/v1/quizzes').flush(
        { status: 409, error: 'QUIZ_ALREADY_EXISTS', message: 'x' },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(created).rejects.toMatchObject({ status: 409, error: { error: 'QUIZ_ALREADY_EXISTS' } });
    });
  });

  describe('update', () => {
    const quiz = { name: 'Soirée famille', question_ids: ['question-3', 'question-1', 'question-2'] };

    it('PUTs the name and the ids of the questions, in order, to the quiz, and nothing else (CA-21)', async () => {
      const updated = service.update('quiz-1', quiz);

      const req = httpMock.expectOne('/api/v1/quizzes/quiz-1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(quiz);
      req.flush({ id: 'quiz-1' });
      await expect(updated).resolves.toBeUndefined();
    });

    it('rejects with the refusal of the hub, so the form can read its code (CA-23, CA-24)', async () => {
      const updated = service.update('quiz-1', quiz);

      httpMock.expectOne('/api/v1/quizzes/quiz-1').flush(
        { status: 409, error: 'QUIZ_ALREADY_EXISTS', message: 'x' },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(updated).rejects.toMatchObject({ status: 409, error: { error: 'QUIZ_ALREADY_EXISTS' } });
    });
  });

  describe('delete', () => {
    it('sends a DELETE to the quiz, whose id is in the address, and resolves when the hub answers 204 (CA-11)', async () => {
      const deleted = service.delete('quiz-1');

      const req = httpMock.expectOne('/api/v1/quizzes/quiz-1');
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await expect(deleted).resolves.toBeUndefined();
    });

    it('rejects with the refusal of the hub, so the list can read its code (CA-12)', async () => {
      const deleted = service.delete('quiz-1');

      httpMock.expectOne('/api/v1/quizzes/quiz-1').flush(
        { status: 403, error: 'QUIZ_IN_USE', message: 'x' },
        { status: 403, statusText: 'Forbidden' },
      );

      await expect(deleted).rejects.toMatchObject({ status: 403, error: { error: 'QUIZ_IN_USE' } });
    });
  });
});
