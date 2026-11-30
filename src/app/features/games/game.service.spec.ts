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
  });
});
