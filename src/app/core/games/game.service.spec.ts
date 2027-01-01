import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GameService } from './game.service';

describe('GameService', () => {
  let service: GameService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GameService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('create', () => {
    it('POSTs the quiz and the names of the participants, in the order given', () => {
      void service.create('quiz-1', ['Léa', 'Tom']);

      const req = httpMock.expectOne('/api/v1/games');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ quiz_id: 'quiz-1', participants: ['Léa', 'Tom'] });
    });

    it('resolves with the id, the quiz and the participants of the game that the hub created', async () => {
      const created = service.create('quiz-1', ['Léa', 'Tom']);

      httpMock.expectOne('/api/v1/games').flush({
        id: 'game-1',
        quiz_id: 'quiz-1',
        status: 'PENDING',
        created_at: '2026-11-30T10:00:00.000Z',
        last_updated_at: null,
        participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }],
      }, { status: 201, statusText: 'Created' });

      await expect(created).resolves.toEqual({
        id: 'game-1',
        quizId: 'quiz-1',
        participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }],
      });
    });

    it('rejects with the refusal of the hub, status and code included, so that the page can tell them apart', async () => {
      const created = service.create('quiz-1', ['Léa']);

      httpMock.expectOne('/api/v1/games').flush(
        { status: 409, error: 'ACTIVE_GAME_EXISTS', message: 'A game is already active.' },
        { status: 409, statusText: 'Conflict' },
      );

      const refusal = await created.catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(HttpErrorResponse);
      expect(refusal).toMatchObject({ status: 409, error: { error: 'ACTIVE_GAME_EXISTS' } });
    });
  });

  describe('start', () => {
    it('POSTs to the start of the game, whose id is in the address', () => {
      void service.start('game-1');

      const req = httpMock.expectOne('/api/v1/games/game-1/start');
      expect(req.request.method).toBe('POST');
    });

    it('resolves with the order and the buzzer that the hub gave to each participant, null when it gave none', async () => {
      const started = service.start('game-1');

      httpMock.expectOne('/api/v1/games/game-1/start').flush({
        id: 'game-1',
        quiz_id: 'quiz-1',
        status: 'OPEN',
        created_at: '2026-11-30T10:00:00.000Z',
        last_updated_at: '2026-11-30T10:05:00.000Z',
        participants: [
          { order: 1, name: 'Léa', buzzer_username: 'quiz_buzzer_01' },
          { order: 2, name: 'Tom', buzzer_username: null },
        ],
      });

      await expect(started).resolves.toMatchObject({
        participants: [
          { order: 1, buzzer_username: 'quiz_buzzer_01' },
          { order: 2, buzzer_username: null },
        ],
      });
    });

    it('rejects with the refusal of the hub, status and code included, as it does for the creation', async () => {
      const started = service.start('game-1');

      httpMock.expectOne('/api/v1/games/game-1/start').flush(
        { status: 422, error: 'INVALID_TRANSITION', message: 'The game cannot go from OPEN to OPEN.' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );

      const refusal = await started.catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(HttpErrorResponse);
      expect(refusal).toMatchObject({ status: 422, error: { error: 'INVALID_TRANSITION' } });
    });
  });

  describe('getAll', () => {
    it.each([1, 3])('GETs page %i of the games, 20 to a page', page => {
      service.getAll(page).subscribe();

      const req = httpMock.expectOne(request => request.url === '/api/v1/games');
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('page')).toBe(String(page));
      expect(req.request.params.get('limit')).toBe('20');
      req.flush({ data: [], page, limit: 20, total: 0, total_pages: 0 });
    });

    it('GETs the number of games asked for, not 20, when a limit is given', () => {
      service.getAll(1, 4).subscribe();

      const req = httpMock.expectOne(request => request.url === '/api/v1/games');
      expect(req.request.params.get('page')).toBe('1');
      expect(req.request.params.get('limit')).toBe('4');
      req.flush({ data: [], page: 1, limit: 4, total: 0, total_pages: 0 });
    });

    it('resolves with the games of the page, each with its id, quiz name, status, creation date and number of participants, and with the paging of the hub', async () => {
      const result = firstValueFrom(service.getAll(2));

      httpMock.expectOne(request => request.url === '/api/v1/games').flush({
        data: [
          {
            id: 'game-2', quiz_id: 'quiz-1', quiz_name: 'Cinéma des années 80', status: 'COMPLETED', created_at: '2026-12-02T10:00:00.000Z',
            last_updated_at: '2026-12-02T11:00:00.000Z',
            participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }],
          },
          {
            id: 'game-1', quiz_id: 'quiz-2', quiz_name: 'Capitales', status: 'PENDING', created_at: '2026-12-01T10:00:00.000Z',
            last_updated_at: null, participants: [{ order: 1, name: 'Zoé' }],
          },
        ],
        page: 2, limit: 20, total: 22, total_pages: 2,
      });

      await expect(result).resolves.toEqual({
        games: [
          { id: 'game-2', quizId: 'quiz-1', quizName: 'Cinéma des années 80', status: 'COMPLETED', createdAt: '2026-12-02T10:00:00.000Z', participantCount: 2 },
          { id: 'game-1', quizId: 'quiz-2', quizName: 'Capitales', status: 'PENDING', createdAt: '2026-12-01T10:00:00.000Z', participantCount: 1 },
        ],
        page: 2,
        total: 22,
        totalPages: 2,
      });
    });
  });

  describe('getById', () => {
    it('GETs the game, whose id is in the address', () => {
      void service.getById('game-1');

      const req = httpMock.expectOne('/api/v1/games/game-1');
      expect(req.request.method).toBe('GET');
    });

    it('resolves with the id, the quiz, the status and the participants of the game that the hub gave', async () => {
      const game = service.getById('game-1');

      httpMock.expectOne('/api/v1/games/game-1').flush({
        id: 'game-1',
        quiz_id: 'quiz-1',
        status: 'PENDING',
        created_at: '2026-11-30T10:00:00.000Z',
        last_updated_at: null,
        participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }],
      });

      await expect(game).resolves.toEqual({
        id: 'game-1',
        quizId: 'quiz-1',
        status: 'PENDING',
        participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }],
      });
    });

    it('rejects with the refusal of the hub, status and code included, so that a missing game is not taken for a game', async () => {
      const game = service.getById('game-1');

      httpMock.expectOne('/api/v1/games/game-1').flush(
        { status: 404, error: 'NOT_FOUND', message: 'The requested game was not found.' },
        { status: 404, statusText: 'Not Found' },
      );

      const refusal = await game.catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(HttpErrorResponse);
      expect(refusal).toMatchObject({ status: 404, error: { error: 'NOT_FOUND' } });
    });
  });

  describe('getResults', () => {
    const hubResults = {
      game_id: 'game-1',
      quiz_id: 'quiz-1',
      status: 'COMPLETED',
      ranking: [
        { rank: 1, order: 2, name: 'Tom', score: 30, total_time_ms: 6000 },
        { rank: 2, order: 1, name: 'Léa', score: 10, total_time_ms: 11000 },
      ],
      questions: [
        {
          question_id: 'question-1',
          answers: [
            { participant_order: 2, answer: 'A', time_ms: 3200, points_earned: 10, cumulative_score: 10 },
            { participant_order: 1, answer: 'B', time_ms: 5000, points_earned: 0, cumulative_score: 0 },
          ],
        },
        { question_id: 'question-2', answers: [] },
      ],
    };

    it('GETs the results of the game, whose id is in the address', () => {
      void service.getResults('game-1');

      const req = httpMock.expectOne('/api/v1/games/game-1/results');
      expect(req.request.method).toBe('GET');
    });

    it('resolves with the ranking and with the answers of each question, in the order of the quiz', async () => {
      const results = service.getResults('game-1');

      httpMock.expectOne('/api/v1/games/game-1/results').flush(hubResults);

      await expect(results).resolves.toEqual({
        status: 'COMPLETED',
        ranking: [
          { rank: 1, order: 2, name: 'Tom', score: 30, totalTimeMs: 6000 },
          { rank: 2, order: 1, name: 'Léa', score: 10, totalTimeMs: 11000 },
        ],
        questions: [
          {
            questionId: 'question-1',
            answers: [
              { participantOrder: 2, answer: 'A', pointsEarned: 10 },
              { participantOrder: 1, answer: 'B', pointsEarned: 0 },
            ],
          },
          { questionId: 'question-2', answers: [] },
        ],
      });
    });

    it('resolves with the status IN_ERROR of a game interrupted, which says that its results are partial (hub US-013 CA-17)', async () => {
      const results = service.getResults('game-1');

      httpMock.expectOne('/api/v1/games/game-1/results').flush({ ...hubResults, status: 'IN_ERROR' });

      await expect(results).resolves.toMatchObject({ status: 'IN_ERROR' });
    });

    it('rejects with the refusal of the hub, status and code included, so that a game still running is not taken for a game without results', async () => {
      const results = service.getResults('game-1');

      httpMock.expectOne('/api/v1/games/game-1/results').flush(
        { status: 409, error: 'GAME_NOT_COMPLETED', message: 'The game is not completed.' },
        { status: 409, statusText: 'Conflict' },
      );

      const refusal = await results.catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(HttpErrorResponse);
      expect(refusal).toMatchObject({ status: 409, error: { error: 'GAME_NOT_COMPLETED' } });
    });
  });

  describe('getLatest', () => {
    it('GETs the first page of the games, one to a page', () => {
      void service.getLatest();

      const req = httpMock.expectOne(request => request.url === '/api/v1/games');
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('page')).toBe('1');
      expect(req.request.params.get('limit')).toBe('1');
    });

    it('resolves with the id, the quiz, the status and the participants of the game that the hub gave', async () => {
      const game = service.getLatest();

      httpMock.expectOne(request => request.url === '/api/v1/games').flush({
        data: [{
          id: 'game-3', quiz_id: 'quiz-2', status: 'OPEN', created_at: '2026-12-03T10:00:00.000Z',
          last_updated_at: '2026-12-03T10:05:00.000Z', participants: [{ order: 1, name: 'Zoé' }],
        }],
        page: 1, limit: 1, total: 3, total_pages: 3,
      });

      await expect(game).resolves.toEqual({
        id: 'game-3',
        quizId: 'quiz-2',
        status: 'OPEN',
        participants: [{ order: 1, name: 'Zoé' }],
      });
    });

    it('resolves with null when the hub has no game', async () => {
      const game = service.getLatest();

      httpMock.expectOne(request => request.url === '/api/v1/games').flush({
        data: [], page: 1, limit: 1, total: 0, total_pages: 0,
      });

      await expect(game).resolves.toBeNull();
    });

    // Verrouille l'hypothèse du jalon Parties (§ 1) : le hub trie du plus récent au plus ancien et refuse
    // une création tant qu'une partie est active (US-010 CA-7), donc la partie active est la première ligne.
    // Le test fige ce qu'Angular suppose du hub ; il ne le prouve pas (voir DEBTS.md).
    it('takes the first row of the page for the latest game, the hub listing the newest first', async () => {
      const game = service.getLatest();

      httpMock.expectOne(request => request.url === '/api/v1/games').flush({
        data: [
          {
            id: 'game-9', quiz_id: 'quiz-1', status: 'PENDING', created_at: '2026-12-03T10:00:00.000Z',
            last_updated_at: null, participants: [{ order: 1, name: 'Léa' }],
          },
          {
            id: 'game-8', quiz_id: 'quiz-1', status: 'COMPLETED', created_at: '2026-12-02T10:00:00.000Z',
            last_updated_at: '2026-12-02T11:00:00.000Z', participants: [{ order: 1, name: 'Léa' }],
          },
        ],
        page: 1, limit: 1, total: 2, total_pages: 2,
      });

      await expect(game).resolves.toMatchObject({ id: 'game-9', status: 'PENDING' });
    });

    it('rejects with the refusal of the hub, so that a failed read is not taken for an absence of game', async () => {
      const game = service.getLatest();

      httpMock.expectOne(request => request.url === '/api/v1/games').flush(
        { status: 500, error: 'INTERNAL_ERROR', message: 'Unexpected error.' },
        { status: 500, statusText: 'Internal Server Error' },
      );

      const refusal = await game.catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(HttpErrorResponse);
      expect(refusal).toMatchObject({ status: 500, error: { error: 'INTERNAL_ERROR' } });
    });
  });

  describe('renameParticipant', () => {
    it('PATCHes the game with the order and the new name of that participant alone, and resolves when the hub answers 200', async () => {
      const renamed = service.renameParticipant('game-1', 2, 'Tomas');

      const req = httpMock.expectOne('/api/v1/games/game-1');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ participants: [{ order: 2, name: 'Tomas' }] });
      req.flush({ id: 'game-1', quiz_id: 'quiz-1', status: 'PENDING', participants: [{ order: 2, name: 'Tomas' }] });

      await expect(renamed).resolves.toBeUndefined();
    });
  });

  describe('delete', () => {
    it('sends a DELETE to the game, whose id is in the address, and resolves when the hub answers 204', async () => {
      const deleted = service.delete('game-1');

      const req = httpMock.expectOne('/api/v1/games/game-1');
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await expect(deleted).resolves.toBeUndefined();
    });

    it('rejects with the refusal of the hub, so that the lobby does not take a refused delete for a deleted game', async () => {
      const deleted = service.delete('game-1');

      httpMock.expectOne('/api/v1/games/game-1').flush(
        { status: 404, error: 'NOT_FOUND', message: 'The requested game was not found.' },
        { status: 404, statusText: 'Not Found' },
      );

      const refusal = await deleted.catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(HttpErrorResponse);
      expect(refusal).toMatchObject({ status: 404, error: { error: 'NOT_FOUND' } });
    });
  });
});
