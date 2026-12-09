import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { PagedResponse } from '../quizzes/quiz.service';
import { Sound, SoundService } from './sound.service';
import { SoundList } from './sound-list';

describe('SoundList', () => {
  const generique: Sound = {
    id: 'sound-1', name: 'Générique', filename: 'generique.wav', url: '/uploads/sounds/sound-1.wav', created_at: '2026-12-01T10:00:00.000Z',
  };

  const pageOf = (
    sounds: Sound[],
    total = sounds.length,
    { page = 1, totalPages = 1 } = {},
  ): PagedResponse<Sound> => ({ data: sounds, page, limit: 20, total, total_pages: totalPages });

  let getAll: ReturnType<typeof vi.fn>;

  const render = (answer: Observable<PagedResponse<Sound>> | ((page: number) => Observable<PagedResponse<Sound>>)) => {
    getAll = vi.fn(typeof answer === 'function' ? ({ page }: { page: number }) => answer(page) : () => answer);
    TestBed.configureTestingModule({
      providers: [{ provide: SoundService, useValue: { getAll } }],
    });
    return TestBed.createComponent(SoundList);
  };

  describe('loading (US-ANG-005 CA-1)', () => {
    it('asks the hub for the first page of 20 jingles, once', async () => {
      const fixture = render(of(pageOf([generique])));

      await fixture.whenStable();

      expect(getAll).toHaveBeenCalledExactlyOnceWith({ page: 1, limit: 20 });
    });
  });
});
