import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { ToastService } from '../../core/toast/toast.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { PagedResponse } from '../../core/quizzes/quiz.service';
import { Sound, SoundService } from '../../core/sounds/sound.service';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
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
  let isConnected: ReturnType<typeof signal<boolean>>;
  let getAll: ReturnType<typeof vi.fn>;

  const render = (jingles: Observable<PagedResponse<Sound>> = of(pageOf([generique, ticTac]))) => {
    send = vi.fn(() => true);
    isConnected = signal(true);
    getAll = vi.fn(() => jingles);
    TestBed.configureTestingModule({
      providers: [
        { provide: WebSocketService, useValue: { send, isConnected } },
        { provide: SoundService, useValue: { getAll } },
      ],
    });
    stubIconIn(SoundPanel);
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
  const jingleSelect = (fixture: ComponentFixture<SoundPanel>) => element(fixture).querySelector<HTMLSelectElement>('[data-testid="jingle-select"]')!;
  const sendButton = (fixture: ComponentFixture<SoundPanel>) => element(fixture).querySelector<HTMLButtonElement>('[data-testid="send-jingle"]')!;
  const choose = async (fixture: ComponentFixture<SoundPanel>, soundId: string) => {
    const select = jingleSelect(fixture);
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

  describe('during a disconnection (decision #142 reopened)', () => {
    it('disables the two system sounds and "Envoyer" while the socket is not connected, and enables them back at the return', async () => {
      const fixture = render();
      await fixture.whenStable();
      await choose(fixture, 'sound-1');

      isConnected.set(false);
      await fixture.whenStable();

      for (const testId of ['sound-waiting', 'sound-suspense', 'send-jingle']) {
        expect(element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)!.disabled).toBe(true);
      }

      isConnected.set(true);
      await fixture.whenStable();

      for (const testId of ['sound-waiting', 'sound-suspense', 'send-jingle']) {
        expect(element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)!.disabled).toBe(false);
      }
    });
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

    it('dresses the jingle select like every select field of the mockup (CA-23)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(jingleSelect(fixture).classList).toContain('field-input');
    });

    it('sends the chosen jingle to every buzzer at the click on "Envoyer", without targets (CA-17)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await choose(fixture, 'sound-2');

      await click(fixture, 'send-jingle');

      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'play_sound', sound_id: 'sound-2' });
    });

    it('keeps the jingle chosen after a send, without any message: a second click sends it again', async () => {
      const fixture = render();
      await fixture.whenStable();
      await choose(fixture, 'sound-2');

      await click(fixture, 'send-jingle');
      await click(fixture, 'send-jingle');

      expect(jingleSelect(fixture).value).toBe('sound-2');
      expect(send.mock.calls).toEqual([
        [{ type: 'play_sound', sound_id: 'sound-2' }],
        [{ type: 'play_sound', sound_id: 'sound-2' }],
      ]);
      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
    });

    it('chooses no jingle at mount and disables "Envoyer" until one is chosen (CA-18)', async () => {
      const fixture = render();
      await fixture.whenStable();

      expect(jingleSelect(fixture).value).toBe('');
      expect(sendButton(fixture).disabled).toBe(true);

      await choose(fixture, 'sound-1');

      expect(sendButton(fixture).disabled).toBe(false);
    });

    it('tells the master with an error toast when the jingles cannot be read, and offers none to send (decision #233)', async () => {
      const fixture = render(throwError(() => new HttpErrorResponse({ status: 500 })));

      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([
        { message: 'Erreur lors du chargement', type: 'error', duration: 4000 },
      ]);
      expect(jingleOptions(fixture)).toEqual([]);
      expect(sendButton(fixture).disabled).toBe(true);
    });
  });
});
