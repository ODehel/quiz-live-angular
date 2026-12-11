import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { ToastService } from '../../core/toast/toast.service';
import { SystemSoundId, WebSocketService } from '../../core/websocket/websocket.service';
import { SoundService } from '../sounds/sound.service';

// Une seule page, lue au montage : au-delà de 100 jingles, les suivants ne sont pas proposés (US-ANG-005 CA-15, voir DEBTS).
const JINGLE_LIMIT = 100;
const TOAST_DURATION = 4000;

// Les sons système et les jingles, déclenchables à tout moment pendant le pilotage : un broadcast, sans `targets` (US-ANG-005 CA-11 à CA-19, CA-16 repoussé).
// Après un envoi, le jingle choisi reste et rien n'est affiché, comme pour les sons système ; un refus du hub est dit par `Play` (`hubErrors$`).
@Component({
  selector: 'app-sound-panel',
  templateUrl: './sound-panel.html',
  styleUrl: './sound-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SoundPanel {
  private readonly hub = inject(WebSocketService);
  private readonly toast = inject(ToastService);
  protected readonly jingles = toSignal(
    inject(SoundService).getAll({ limit: JINGLE_LIMIT }).pipe(
      map(({ data }) => data),
      catchError(() => {
        this.toast.add({ message: 'Erreur lors du chargement', type: 'error', duration: TOAST_DURATION });
        return of([]);
      }),
    ),
    { initialValue: [] },
  );
  protected readonly selectedId = signal<string | null>(null);
  protected readonly canSend = computed(() => this.selectedId() !== null);

  protected play(sound_id: SystemSoundId): void {
    this.hub.send({ type: 'trigger_system_sound', sound_id });
  }

  protected sendJingle(): void {
    this.hub.send({ type: 'play_sound', sound_id: this.selectedId()! });
  }
}
