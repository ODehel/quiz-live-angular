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
  });
});
