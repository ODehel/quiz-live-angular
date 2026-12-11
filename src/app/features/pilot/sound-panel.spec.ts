import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { PagedResponse } from '../quizzes/quiz.service';
import { Sound, SoundService } from '../sounds/sound.service';
import { SoundPanel } from './sound-panel';

describe('SoundPanel', () => {
  const generique: Sound = {
    id: 'sound-1', name: 'Générique', filename: 'generique.wav', url: '/uploads/sounds/sound-1.wav', created_at: '2026-12-02T10:00:00.000Z',
  };
  const ticTac: Sound = {
    id: 'sound-2', name: 'Tic-tac final', filename: 'tic-tac.wav', url: '/uploads/sounds/sound-2.wav', created_at: '2026-12-01T10:00:00.000Z',
  };
  const pageOf = (sounds: Sound[]): PagedResponse<Sound> => ({ data: sounds, page: 1, limit: 100, total: sounds.length, total_pages: 1 });

  let send: ReturnType<typeof vi.fn>;
  let getAll: ReturnType<typeof vi.fn>;

  const render = (jingles: Observable<PagedResponse<Sound>> = of(pageOf([generique, ticTac]))) => {
    send = vi.fn();
    getAll = vi.fn(() => jingles);
    TestBed.configureTestingModule({
      providers: [
        { provide: WebSocketService, useValue: { send } },
        { provide: SoundService, useValue: { getAll } },
      ],
    });
    return TestBed.createComponent(SoundPanel);
  };
  const element = (fixture: ComponentFixture<SoundPanel>) => fixture.nativeElement as HTMLElement;
  const click = async (fixture: ComponentFixture<SoundPanel>, testId: string) => {
    element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
    await fixture.whenStable();
  };
  const jingleOptions = (fixture: ComponentFixture<SoundPanel>) =>
    Array.from(element(fixture).querySelectorAll<HTMLOptionElement>('[data-testid="jingle-option"]'))
      .map(option => ({ value: option.value, name: option.textContent?.trim() }));
  const choose = async (fixture: ComponentFixture<SoundPanel>, soundId: string) => {
    const select = element(fixture).querySelector<HTMLSelectElement>('[data-testid="jingle-select"]')!;
    select.value = soundId;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };

  it.each([
    { testId: 'sound-waiting', sound_id: 'WAITING', ca: 'CA-12' },
    { testId: 'sound-suspense', sound_id: 'SUSPENSE', ca: 'CA-13' },
  ])('sends the system sound $sound_id to every buzzer at the click on its button, without targets (US-ANG-005 $ca)', async ({ testId, sound_id }) => {
    const fixture = render();
    await fixture.whenStable();

    await click(fixture, testId);

    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_system_sound', sound_id });
  });

  describe('the jingles (US-ANG-005 CA-15 to CA-19)', () => {
    it('lists the jingles of the hub in a select, read once at mount, 100 at most in a single page (CA-15)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(getAll).toHaveBeenCalledExactlyOnceWith({ limit: 100 });
      expect(jingleOptions(fixture)).toEqual([
        { value: 'sound-1', name: 'Générique' },
        { value: 'sound-2', name: 'Tic-tac final' },
      ]);
    });

    it('sends the chosen jingle to every buzzer at the click on "Envoyer", without targets (CA-17)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await choose(fixture, 'sound-2');

      await click(fixture, 'send-jingle');

      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'play_sound', sound_id: 'sound-2' });
    });
  });
});
