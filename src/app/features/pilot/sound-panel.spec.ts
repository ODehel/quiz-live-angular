import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { SoundPanel } from './sound-panel';

describe('SoundPanel', () => {
  let send: ReturnType<typeof vi.fn>;

  const render = () => {
    send = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: WebSocketService, useValue: { send } }] });
    return TestBed.createComponent(SoundPanel);
  };
  const click = async (fixture: ComponentFixture<SoundPanel>, testId: string) => {
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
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
});
