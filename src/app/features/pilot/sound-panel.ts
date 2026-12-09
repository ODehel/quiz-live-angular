import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SystemSoundId, WebSocketService } from '../../core/websocket/websocket.service';

// Les sons système, déclenchables à tout moment pendant le pilotage : un broadcast, sans `targets` (US-ANG-005 CA-11 à CA-13).
@Component({
  selector: 'app-sound-panel',
  templateUrl: './sound-panel.html',
  styleUrl: './sound-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SoundPanel {
  private readonly hub = inject(WebSocketService);

  protected play(sound_id: SystemSoundId): void {
    this.hub.send({ type: 'trigger_system_sound', sound_id });
  }
}
