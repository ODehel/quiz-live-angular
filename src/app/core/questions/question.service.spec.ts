import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CreateQuestionDto, QuestionList, QuestionService } from './question.service';

describe('QuestionService', () => {
  let service: QuestionService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(QuestionService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('GETs a single question, without a page, to count them', () => {
    service.count().subscribe();

    const req = httpMock.expectOne('/api/v1/questions?limit=1');
    expect(req.request.method).toBe('GET');
    req.flush({ data: [], page: 1, limit: 1, total: 0, total_pages: 0 });
  });

  it('gives the total counted by the hub, not the number of questions in the page', () => {
    let result: number | undefined;
    service.count().subscribe(total => result = total);

    httpMock.expectOne('/api/v1/questions?limit=1').flush({
      data: [{ id: 'question-1' }],
      page: 1,
      limit: 1,
      total: 147,
      total_pages: 147,
    });

    expect(result).toBe(147);
  });

  it('fails when the hub fails', () => {
    let failed = false;
    service.count().subscribe({ error: () => failed = true });

    httpMock.expectOne('/api/v1/questions?limit=1').flush('boom', { status: 500, statusText: 'Server Error' });

    expect(failed).toBe(true);
  });
  describe('list', () => {
    const hubQuestion = {
      id: 'question-1',
      theme_id: 'theme-1',
      title: 'Quelle est la capitale de l\'Australie ?',
      type: 'MCQ',
      correct_answer: 'Canberra',
      choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'],
      level: 3,
      time_limit: 30,
      points: 200,
      image_path: '/uploads/questions/question-1-image.jpg',
      audio_path: null,
      created_at: '2026-10-14T12:00:00.000Z',
      last_updated_at: null,
    };

    it('GETs the first page of 20 questions', () => {
      service.list().subscribe();

      const req = httpMock.expectOne('/api/v1/questions?page=1&limit=20');
      expect(req.request.method).toBe('GET');
      req.flush({ data: [], page: 1, limit: 20, total: 0, total_pages: 0 });
    });

    it('GETs the page asked for, always 20 questions at a time', () => {
      service.list(3).subscribe();

      const req = httpMock.expectOne('/api/v1/questions?page=3&limit=20');
      expect(req.request.method).toBe('GET');
      req.flush({ data: [], page: 3, limit: 20, total: 41, total_pages: 3 });
    });

    it('sends the theme, the type and the level range it is asked for, under the hub names', () => {
      service.list(1, { themeId: 'theme-2', type: 'SPEED', levelMin: 2, levelMax: 4 }).subscribe();

      const req = httpMock.expectOne('/api/v1/questions?page=1&limit=20&theme_id=theme-2&type=SPEED&level_min=2&level_max=4');
      expect(req.request.method).toBe('GET');
      req.flush({ data: [], page: 1, limit: 20, total: 0, total_pages: 0 });
    });

    it('sends the duration and points ranges under the hub names', () => {
      service.list(1, { timeLimitMin: 10, timeLimitMax: 30, pointsMin: 5, pointsMax: 20 }).subscribe();

      const req = httpMock.expectOne('/api/v1/questions?page=1&limit=20&time_limit_min=10&time_limit_max=30&points_min=5&points_max=20');
      expect(req.request.method).toBe('GET');
      req.flush({ data: [], page: 1, limit: 20, total: 0, total_pages: 0 });
    });

    it('sends only the filters that are set, a level bound of 1 included', () => {
      service.list(2, { levelMin: 1 }).subscribe();

      const req = httpMock.expectOne('/api/v1/questions?page=2&limit=20&level_min=1');
      expect(req.request.params.has('level_max')).toBe(false);
      req.flush({ data: [], page: 2, limit: 20, total: 0, total_pages: 0 });
    });

    it('gives each question with the fields the list shows, in the hub order', () => {
      let result: QuestionList | undefined;
      service.list().subscribe(list => result = list);

      httpMock.expectOne('/api/v1/questions?page=1&limit=20').flush({
        data: [
          hubQuestion,
          { ...hubQuestion, id: 'question-2', theme_id: 'theme-2', title: 'Reconnaissez ce morceau', type: 'SPEED', choices: undefined, level: 4, time_limit: 15, points: 300, image_path: null, audio_path: '/uploads/questions/question-2-audio.mp3' },
        ],
        page: 1,
        limit: 20,
        total: 2,
        total_pages: 1,
      });

      expect(result?.questions).toEqual([
        { id: 'question-1', themeId: 'theme-1', title: 'Quelle est la capitale de l\'Australie ?', type: 'MCQ', level: 3, timeLimit: 30, points: 200, imagePath: '/uploads/questions/question-1-image.jpg', audioPath: null },
        { id: 'question-2', themeId: 'theme-2', title: 'Reconnaissez ce morceau', type: 'SPEED', level: 4, timeLimit: 15, points: 300, imagePath: null, audioPath: '/uploads/questions/question-2-audio.mp3' },
      ]);
    });

    it('gives the total counted by the hub, not the number of questions in the page', () => {
      let result: QuestionList | undefined;
      service.list().subscribe(list => result = list);

      httpMock.expectOne('/api/v1/questions?page=1&limit=20').flush({
        data: [hubQuestion],
        page: 1,
        limit: 20,
        total: 147,
        total_pages: 8,
      });

      expect(result?.total).toBe(147);
    });

    it('gives the page and the number of pages the hub answers with, not the ones asked for', () => {
      let result: QuestionList | undefined;
      service.list(2).subscribe(list => result = list);

      httpMock.expectOne('/api/v1/questions?page=2&limit=20').flush({
        data: [hubQuestion],
        page: 2,
        limit: 20,
        total: 41,
        total_pages: 3,
      });

      expect(result?.page).toBe(2);
      expect(result?.totalPages).toBe(3);
    });

    it('fails when the hub fails', () => {
      let failed = false;
      service.list().subscribe({ error: () => failed = true });

      httpMock.expectOne('/api/v1/questions?page=1&limit=20').flush('boom', { status: 500, statusText: 'Server Error' });

      expect(failed).toBe(true);
    });
  });

  describe('listForQuiz', () => {
    const pageUrl = (page: number) => `/api/v1/questions?page=${page}&limit=100`;
    const hubQuestion = (rank: number) => ({
      id: `question-${rank}`, theme_id: 'theme-1', title: `Question ${rank}`, type: 'MCQ', level: 2, time_limit: 30, points: 10, image_path: null, audio_path: null,
    });
    const answer = (page: number, ranks: number[], total: number, totalPages: number) =>
      httpMock.expectOne(pageUrl(page)).flush({ data: ranks.map(hubQuestion), page, limit: 100, total, total_pages: totalPages });
    const idsOf = (bank: unknown) => (bank as { questions: { id: string }[] }).questions.map(({ id }) => id);

    it.each([
      ['no question', [], 0],
      ['100 questions, a single page', [1], 1],
    ])('reads the first page of 100 questions, the biggest the hub gives, and no other with %s (CA-1)', (_, ranks, totalPages) => {
      let result: unknown;
      service.listForQuiz().subscribe(bank => result = bank);

      answer(1, ranks, ranks.length, totalPages);

      expect(idsOf(result)).toEqual(ranks.map(rank => `question-${rank}`));
    });

    it('keeps the id, the title, the type and the level of each question, in the order of the hub (CA-6)', () => {
      let result: unknown;
      service.listForQuiz().subscribe(bank => result = bank);

      httpMock.expectOne(pageUrl(1)).flush({
        data: [
          { id: 'question-2', theme_id: 'theme-2', title: 'Reconnaissez ce morceau', type: 'SPEED', level: 4, time_limit: 15, points: 30, image_path: null, audio_path: null },
          { id: 'question-1', theme_id: 'theme-1', title: 'Quel est le plus grand océan ?', type: 'MCQ', level: 2, time_limit: 30, points: 10, image_path: null, audio_path: null },
        ],
        page: 1,
        limit: 100,
        total: 2,
        total_pages: 1,
      });

      expect(result).toEqual({
        questions: [
          { id: 'question-2', title: 'Reconnaissez ce morceau', type: 'SPEED', level: 4 },
          { id: 'question-1', title: 'Quel est le plus grand océan ?', type: 'MCQ', level: 2 },
        ],
        total: 2,
      });
    });

    it('reads every following page, and gives the questions once, in the order of the pages whatever the order of the answers (CA-12)', () => {
      const results: unknown[] = [];
      service.listForQuiz().subscribe(bank => results.push(bank));

      answer(1, [5, 4], 5, 3);
      answer(3, [1], 5, 3);
      expect(results).toEqual([]);
      answer(2, [3, 2], 5, 3);

      expect(results.map(idsOf)).toEqual([['question-5', 'question-4', 'question-3', 'question-2', 'question-1']]);
    });

    it.each([1, 2])('fails when the hub fails on page %i (CA-4)', failing => {
      let failed = false;
      service.listForQuiz().subscribe({ error: () => failed = true });

      if (failing === 2) answer(1, [2], 2, 2);
      httpMock.expectOne(pageUrl(failing)).flush('boom', { status: 500, statusText: 'Server Error' });

      expect(failed).toBe(true);
    });
  });

  describe('getById', () => {
    const hubSpeedQuestion = {
      id: 'question-1',
      theme_id: 'theme-1',
      title: 'Quel est le plus grand océan ?',
      type: 'SPEED',
      correct_answer: 'Le Pacifique',
      level: 2,
      time_limit: 20,
      points: 30,
      image_path: null,
      audio_path: null,
      created_at: '2026-10-14T12:00:00.000Z',
      last_updated_at: null,
    };

    it('GETs the question by its id', () => {
      service.getById('question-1').subscribe();

      const req = httpMock.expectOne('/api/v1/questions/question-1');
      expect(req.request.method).toBe('GET');
      req.flush(hubSpeedQuestion);
    });

    it('gives the correct answer, the points and the theme, and nothing else: what the master needs to judge a buzz and the header shows (decision #138, CA-53)', () => {
      let result: unknown;
      service.getById('question-1').subscribe(question => result = question);

      httpMock.expectOne('/api/v1/questions/question-1').flush(hubSpeedQuestion);

      expect(result).toEqual({ correct_answer: 'Le Pacifique', points: 30, theme_id: 'theme-1' });
    });

    it('fails when the hub fails, so that the screen shows no answer rather than a wrong one', () => {
      let failed = false;
      service.getById('question-1').subscribe({ error: () => failed = true });

      httpMock.expectOne('/api/v1/questions/question-1').flush('boom', { status: 404, statusText: 'Not Found' });

      expect(failed).toBe(true);
    });
  });

  describe('read (the whole question, for the edit form)', () => {
    it('GETs the question by id and gives all it holds, in camelCase, choices of an MCQ included', () => {
      let result: unknown;
      service.read('question-1').subscribe(question => result = question);

      const req = httpMock.expectOne('/api/v1/questions/question-1');
      expect(req.request.method).toBe('GET');
      req.flush({
        id: 'question-1', theme_id: 'theme-1', title: 'Quelle est la capitale de l\'Australie ?', type: 'MCQ',
        choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], correct_answer: 'Canberra',
        level: 4, time_limit: 25, points: 12, image_path: '/uploads/questions/question-1-image.jpg', audio_path: null,
        created_at: '2026-10-14T12:00:00.000Z', last_updated_at: null,
      });

      expect(result).toEqual({
        type: 'MCQ', themeId: 'theme-1', title: 'Quelle est la capitale de l\'Australie ?',
        choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], correctAnswer: 'Canberra', level: 4, timeLimit: 25, points: 12,
        imagePath: '/uploads/questions/question-1-image.jpg', audioPath: null,
      });
    });

    it('gives a SPEED without choices, even if the hub sends some', () => {
      let result: unknown;
      service.read('question-2').subscribe(question => result = question);

      httpMock.expectOne('/api/v1/questions/question-2').flush({
        id: 'question-2', theme_id: 'theme-2', title: 'Quel est le plus grand océan ?', type: 'SPEED',
        choices: ['a', 'b', 'c', 'd'], correct_answer: 'Le Pacifique', level: 2, time_limit: 15, points: 30,
      });

      expect(result).toEqual({
        type: 'SPEED', themeId: 'theme-2', title: 'Quel est le plus grand océan ?', correctAnswer: 'Le Pacifique', level: 2, timeLimit: 15, points: 30, imagePath: null, audioPath: null,
      });
    });

    it('fails when the hub fails, with its refusal', () => {
      let failure: unknown;
      service.read('question-1').subscribe({ error: error => failure = error });

      httpMock.expectOne('/api/v1/questions/question-1').flush(
        { status: 404, error: 'NOT_FOUND', message: 'x' }, { status: 404, statusText: 'Not Found' });

      expect(failure).toMatchObject({ status: 404, error: { error: 'NOT_FOUND' } });
    });
  });

  describe('create', () => {
    const mcq: CreateQuestionDto = {
      type: 'MCQ',
      theme_id: 'theme-1',
      title: 'Quelle est la capitale de l\'Australie ?',
      choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'],
      correct_answer: 'Canberra',
      level: 3,
      time_limit: 30,
      points: 10,
    };

    it('POSTs the whole question to the hub, as the form built it', async () => {
      const created = service.create(mcq);

      const req = httpMock.expectOne('/api/v1/questions');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(mcq);
      req.flush({ id: 'question-9' }, { status: 201, statusText: 'Created' });
      await expect(created).resolves.toBeUndefined();
    });

    it('rejects with the refusal of the hub, so the form can read its code', async () => {
      const created = service.create(mcq);

      httpMock.expectOne('/api/v1/questions').flush(
        { status: 409, error: 'QUESTION_ALREADY_EXISTS', message: 'x' },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(created).rejects.toMatchObject({ status: 409, error: { error: 'QUESTION_ALREADY_EXISTS' } });
    });
  });

  describe('update', () => {
    const speed: CreateQuestionDto = {
      type: 'SPEED',
      theme_id: 'theme-2',
      title: 'Quel est le plus grand océan ?',
      correct_answer: 'Le Pacifique',
      level: 2,
      time_limit: 15,
      points: 30,
    };

    it('PUTs the whole question to its own url, as the form built it', async () => {
      const updated = service.update('question-2', speed);

      const req = httpMock.expectOne('/api/v1/questions/question-2');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(speed);
      req.flush({ id: 'question-2' });
      await expect(updated).resolves.toBeUndefined();
    });

    it('rejects with the refusal of the hub, so the form can read its code', async () => {
      const updated = service.update('question-2', speed);

      httpMock.expectOne('/api/v1/questions/question-2').flush(
        { status: 409, error: 'QUESTION_ALREADY_EXISTS', message: 'x' },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(updated).rejects.toMatchObject({ status: 409, error: { error: 'QUESTION_ALREADY_EXISTS' } });
    });
  });

  describe('delete', () => {
    it('DELETEs the question at its own url and reads nothing of the 204', async () => {
      const deleted = service.delete('question-2');

      const req = httpMock.expectOne('/api/v1/questions/question-2');
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await expect(deleted).resolves.toBeUndefined();
    });

    it('rejects with the refusal of the hub, so the list can read its code', async () => {
      const deleted = service.delete('question-2');

      httpMock.expectOne('/api/v1/questions/question-2').flush(
        { status: 409, error: 'QUESTION_IN_QUIZ', message: 'x' },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(deleted).rejects.toMatchObject({ status: 409, error: { error: 'QUESTION_IN_QUIZ' } });
    });
  });

  describe('media (US-ANG-003 CA-34 à CA-38)', () => {
    const uploaded = (kind: 'image' | 'audio', path: string) => ({
      id: 'question-1', image_path: kind === 'image' ? path : null, audio_path: kind === 'audio' ? path : null, last_updated_at: '2026-12-22T10:00:00.000Z',
    });

    it('POSTs an image as multipart with its type and the file, typed image/jpeg whatever the browser said', async () => {
      const result = service.uploadMedia('question-1', 'image', new File(['jpeg'], 'carte.jpg', { type: '' }));

      const req = httpMock.expectOne('/api/v1/questions/question-1/media');
      expect(req.request.method).toBe('POST');
      const body = req.request.body as FormData;
      expect(body.get('type')).toBe('image');
      const file = body.get('file') as File;
      expect(file.name).toBe('carte.jpg');
      expect(file.type).toBe('image/jpeg');
      req.flush(uploaded('image', '/uploads/questions/question-1-image.jpg'));

      await expect(result).resolves.toBe('/uploads/questions/question-1-image.jpg');
    });

    it('POSTs a sound typed audio/wav and gives the audio path the hub stored', async () => {
      const result = service.uploadMedia('question-1', 'audio', new File(['RIFF'], 'son.wav', { type: 'audio/x-wav' }));

      const req = httpMock.expectOne('/api/v1/questions/question-1/media');
      const body = req.request.body as FormData;
      expect(body.get('type')).toBe('audio');
      expect((body.get('file') as File).type).toBe('audio/wav');
      req.flush(uploaded('audio', '/uploads/questions/question-1-audio.wav'));

      await expect(result).resolves.toBe('/uploads/questions/question-1-audio.wav');
    });

    it('fails with the refusal of the hub when it refuses the file', async () => {
      const result = service.uploadMedia('question-1', 'image', new File(['x'], 'carte.jpg', { type: 'image/jpeg' }));

      httpMock.expectOne('/api/v1/questions/question-1/media')
        .flush({ error: 'INVALID_MEDIA_TYPE' }, { status: 400, statusText: 'Bad Request' });

      await expect(result).rejects.toMatchObject({ status: 400, error: { error: 'INVALID_MEDIA_TYPE' } });
    });

    it('DELETEs the image of a question, and its sound', async () => {
      const image = service.deleteMedia('question-1', 'image');
      const req = httpMock.expectOne('/api/v1/questions/question-1/media/image');
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await expect(image).resolves.toBeUndefined();

      const audio = service.deleteMedia('question-1', 'audio');
      httpMock.expectOne('/api/v1/questions/question-1/media/audio').flush(null, { status: 204, statusText: 'No Content' });
      await expect(audio).resolves.toBeUndefined();
    });

    it('fails with the refusal of the hub when it refuses the deletion', async () => {
      const result = service.deleteMedia('question-1', 'image');

      httpMock.expectOne('/api/v1/questions/question-1/media/image')
        .flush({ error: 'NOT_FOUND' }, { status: 404, statusText: 'Not Found' });

      await expect(result).rejects.toMatchObject({ status: 404 });
    });

    it('reads a stored file as a blob from its path, which the token-bearing interceptor can sign', async () => {
      const result = service.readMedia('/uploads/questions/question-1-image.jpg');

      const req = httpMock.expectOne('/uploads/questions/question-1-image.jpg');
      expect(req.request.method).toBe('GET');
      expect(req.request.responseType).toBe('blob');
      const blob = new Blob(['jpeg'], { type: 'image/jpeg' });
      req.flush(blob);

      await expect(result).resolves.toBe(blob);
    });
  });
});
