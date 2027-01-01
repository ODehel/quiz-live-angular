import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { ToastService } from '../../core/toast/toast.service';
import { GameStateService } from '../../core/game-state/game-state.service';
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
  let connectedBuzzers: ReturnType<typeof signal<string[]>>;
  let buzzersKnown: ReturnType<typeof signal<boolean>>;

  const render = (jingles: Observable<PagedResponse<Sound>> = of(pageOf([generique, ticTac]))) => {
    send = vi.fn(() => true);
    isConnected = signal(true);
    getAll = vi.fn(() => jingles);
    connectedBuzzers = signal(['quiz_buzzer_01', 'quiz_buzzer_02']);
    buzzersKnown = signal(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: WebSocketService, useValue: { send, isConnected } },
        { provide: SoundService, useValue: { getAll } },
        { provide: GameStateService, useValue: { connectedBuzzers, buzzersKnown } },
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

  const allBox = (fixture: ComponentFixture<SoundPanel>) => element(fixture).querySelector<HTMLInputElement>('[data-testid="target-all"]')!;
  const buzzerBoxes = (fixture: ComponentFixture<SoundPanel>) =>
    Array.from(element(fixture).querySelectorAll<HTMLInputElement>('[data-testid="target-buzzer"]'));
  const buzzerBox = (fixture: ComponentFixture<SoundPanel>, username: string) =>
    buzzerBoxes(fixture).find(box => box.closest('label')?.textContent?.trim() === username)!;
  const targetsButton = (fixture: ComponentFixture<SoundPanel>) => element(fixture).querySelector<HTMLButtonElement>('[data-testid="targets-toggle"]')!;
  const popover = (fixture: ComponentFixture<SoundPanel>) => element(fixture).querySelector<HTMLElement>('[data-testid="targets-popover"]');
  const openTargets = async (fixture: ComponentFixture<SoundPanel>) => {
    targetsButton(fixture).click();
    await fixture.whenStable();
  };
  const toggle = async (fixture: ComponentFixture<SoundPanel>, box: HTMLInputElement) => {
    box.click();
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

  it('says in the system sounds row that they go to every buzzer, and keeps the targets button out of that row (US-ANG-005 CA-12, CA-13, CA-16)', async () => {
    const fixture = render();
    await fixture.whenStable();

    const row = element(fixture).querySelector<HTMLElement>('[role="group"][aria-label="Sons système"]')!;

    expect(row.querySelector('[data-testid="system-sounds-scope"]')?.textContent?.trim()).toBe('À tous');
    expect(row.contains(targetsButton(fixture))).toBe(false);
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

    it('shows the name of the chosen jingle in full under the jingle row, and nothing before one is chosen', async () => {
      const fixture = render();
      await fixture.whenStable();
      const chosen = () => element(fixture).querySelector<HTMLElement>('[data-testid="jingle-chosen"]');

      expect(chosen()).toBeNull();

      await choose(fixture, 'sound-2');

      expect(chosen()?.textContent?.trim()).toBe('Tic-tac final');
      expect(chosen()?.closest('.sound-row')).toBeNull();
    });

    it('names the chosen jingle on the select with a title, so the hover reads it whole too', async () => {
      const fixture = render();
      await fixture.whenStable();

      expect(jingleSelect(fixture).title).toBe('');

      await choose(fixture, 'sound-1');

      expect(jingleSelect(fixture).title).toBe('Générique');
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
  describe('the targeting of the buzzers (US-ANG-005 CA-16, CA-17)', () => {
    it('puts the targets button in the row of the jingle, with the select and « Envoyer », and adds no row of its own (CA-16)', async () => {
      const fixture = render();
      await fixture.whenStable();

      const row = element(fixture).querySelector('[role="group"][aria-label="Jingles"]')!;
      expect(row.contains(targetsButton(fixture))).toBe(true);
      expect(row.contains(jingleSelect(fixture))).toBe(true);
      expect(row.contains(sendButton(fixture))).toBe(true);
      expect(element(fixture).querySelectorAll('.sound-body > *').length).toBe(2);
    });

    it('shows the boxes only in a popover that the targets button opens and closes, with aria-haspopup and aria-expanded (CA-16)', async () => {
      const fixture = render();
      await fixture.whenStable();

      expect(targetsButton(fixture).classList).toContain('btn-secondary');
      expect(targetsButton(fixture).getAttribute('aria-haspopup')).toBe('dialog');
      expect(targetsButton(fixture).getAttribute('aria-expanded')).toBe('false');
      expect(popover(fixture)).toBeNull();
      expect(allBox(fixture)).toBeNull();

      await openTargets(fixture);
      expect(targetsButton(fixture).getAttribute('aria-expanded')).toBe('true');
      expect(popover(fixture)).not.toBeNull();
      expect(allBox(fixture)).not.toBeNull();

      await openTargets(fixture);
      expect(targetsButton(fixture).getAttribute('aria-expanded')).toBe('false');
      expect(popover(fixture)).toBeNull();
    });

    it('closes the popover at Escape and gives the focus back to the button (CA-16)', async () => {
      const fixture = render();
      document.body.appendChild(element(fixture));
      await fixture.whenStable();
      await openTargets(fixture);
      buzzerBoxes(fixture)[0].focus();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(popover(fixture)).toBeNull();
      expect(targetsButton(fixture).getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(targetsButton(fixture));
      element(fixture).remove();
    });

    it('closes the popover at a click outside of the button and of it, not at a click inside it (CA-16)', async () => {
      const fixture = render();
      document.body.appendChild(element(fixture));
      await fixture.whenStable();
      await openTargets(fixture);

      allBox(fixture).click();
      await fixture.whenStable();
      expect(popover(fixture)).not.toBeNull();

      jingleSelect(fixture).click();
      await fixture.whenStable();
      expect(popover(fixture)).toBeNull();

      await openTargets(fixture);
      document.body.click();
      await fixture.whenStable();
      expect(popover(fixture)).toBeNull();
      element(fixture).remove();
    });

    it('does nothing at Escape while the popover is closed, and keeps the focus where it is (CA-16)', async () => {
      const fixture = render();
      document.body.appendChild(element(fixture));
      await fixture.whenStable();
      jingleSelect(fixture).focus();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(document.activeElement).toBe(jingleSelect(fixture));
      element(fixture).remove();
    });

    it.each([
      { clicks: [] as string[], label: 'Cibles : Tous' },
      { clicks: ['quiz_buzzer_02'], label: 'Cibles : 1 buzzer' },
      { clicks: ['quiz_buzzer_01', 'quiz_buzzer_02'], label: 'Cibles : 2 buzzers' },
      { clicks: ['Tous'], label: 'Cibles : 0 buzzer' },
    ])('sums up the target in the label of the button: $label (CA-16)', async ({ clicks, label }) => {
      const fixture = render();
      await fixture.whenStable();
      await openTargets(fixture);
      for (const name of clicks) {
        await toggle(fixture, name === 'Tous' ? allBox(fixture) : buzzerBox(fixture, name));
      }

      expect(targetsButton(fixture).textContent?.trim()).toBe(label);
    });

    it('offers "Tous", checked, then one unchecked box per connected buzzer named by its username, in the popover of the targets button (CA-16)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await openTargets(fixture);

      expect(allBox(fixture).closest('label')?.textContent?.trim()).toBe('Tous');
      expect(allBox(fixture).checked).toBe(true);
      expect(buzzerBoxes(fixture).map(box => ({ name: box.closest('label')?.textContent?.trim(), checked: box.checked }))).toEqual([
        { name: 'quiz_buzzer_01', checked: false },
        { name: 'quiz_buzzer_02', checked: false },
      ]);
    });

    it('unchecks "Tous" when a buzzer is checked, and sends the jingle to the checked buzzers only, in their list order (CA-16, CA-17)', async () => {
      const fixture = render();
      connectedBuzzers.set(['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03']);
      await fixture.whenStable();
      await choose(fixture, 'sound-2');
      await openTargets(fixture);

      await toggle(fixture, buzzerBox(fixture, 'quiz_buzzer_03'));
      await toggle(fixture, buzzerBox(fixture, 'quiz_buzzer_01'));
      await click(fixture, 'send-jingle');
      await openTargets(fixture);

      expect(allBox(fixture).checked).toBe(false);
      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'play_sound', sound_id: 'sound-2', targets: ['quiz_buzzer_01', 'quiz_buzzer_03'] });
    });

    it('unchecks the buzzers when "Tous" is checked back, and sends to every buzzer again without targets (CA-16, CA-17)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await choose(fixture, 'sound-2');
      await openTargets(fixture);
      await toggle(fixture, buzzerBox(fixture, 'quiz_buzzer_02'));

      await toggle(fixture, allBox(fixture));
      await click(fixture, 'send-jingle');
      await openTargets(fixture);

      expect(allBox(fixture).checked).toBe(true);
      expect(buzzerBoxes(fixture).map(box => box.checked)).toEqual([false, false]);
      expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'play_sound', sound_id: 'sound-2' });
    });

    it('disables "Envoyer" while nothing is targeted, "Tous" and every buzzer unchecked, even with a jingle chosen (CA-16)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await choose(fixture, 'sound-1');
      await openTargets(fixture);

      await toggle(fixture, buzzerBox(fixture, 'quiz_buzzer_01'));
      expect(sendButton(fixture).disabled).toBe(false);
      await toggle(fixture, buzzerBox(fixture, 'quiz_buzzer_01'));
      expect(allBox(fixture).checked).toBe(false);
      expect(sendButton(fixture).disabled).toBe(true);

      await toggle(fixture, allBox(fixture));
      expect(sendButton(fixture).disabled).toBe(false);
      await toggle(fixture, allBox(fixture));
      expect(sendButton(fixture).disabled).toBe(true);
    });

    it.each([
      { cause: 'no game_state_sync accepted yet', unknown: () => buzzersKnown.set(false) },
      { cause: 'the socket is not authenticated', unknown: () => isConnected.set(false) },
    ])('offers no buzzer box while the list is unknown ($cause), then one per buzzer once known (CA-16, CA-13b)', async ({ unknown }) => {
      const fixture = render();
      unknown();
      await fixture.whenStable();
      await openTargets(fixture);

      expect(allBox(fixture).checked).toBe(true);
      expect(buzzerBoxes(fixture)).toHaveLength(0);

      buzzersKnown.set(true);
      isConnected.set(true);
      await fixture.whenStable();
      expect(buzzerBoxes(fixture)).toHaveLength(2);
    });

    it('drops a buzzer that disconnects from the list and from the selection, and does not check it again when it comes back (CA-16)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await choose(fixture, 'sound-2');
      await openTargets(fixture);
      await toggle(fixture, buzzerBox(fixture, 'quiz_buzzer_01'));
      await toggle(fixture, buzzerBox(fixture, 'quiz_buzzer_02'));

      connectedBuzzers.set(['quiz_buzzer_02']);
      await fixture.whenStable();
      expect(buzzerBoxes(fixture).map(box => box.closest('label')?.textContent?.trim())).toEqual(['quiz_buzzer_02']);
      await click(fixture, 'send-jingle');
      connectedBuzzers.set(['quiz_buzzer_01', 'quiz_buzzer_02']);
      await fixture.whenStable();
      await click(fixture, 'send-jingle');
      await openTargets(fixture);

      expect(buzzerBoxes(fixture).map(box => box.checked)).toEqual([false, true]);
      expect(send.mock.calls).toEqual([
        [{ type: 'play_sound', sound_id: 'sound-2', targets: ['quiz_buzzer_02'] }],
        [{ type: 'play_sound', sound_id: 'sound-2', targets: ['quiz_buzzer_02'] }],
      ]);
    });
  });
});
