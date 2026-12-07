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

  it('sends the system sound WAITING to every buzzer at the click on "Waiting" (US-ANG-005 CA-12)', async () => {
    const fixture = render();
    await fixture.whenStable();

    await click(fixture, 'sound-waiting');

    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'trigger_system_sound', sound_id: 'WAITING' });
  });
});
