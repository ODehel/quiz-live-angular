import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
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
  });
});
