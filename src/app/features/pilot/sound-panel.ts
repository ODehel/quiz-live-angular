import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { ToastService } from '../../core/toast/toast.service';
import { SystemSoundId, WebSocketService } from '../../core/websocket/websocket.service';
import { SoundService } from '../../core/sounds/sound.service';
import { Icon } from '../../shared/ui/icon/icon';
import { injectBuzzersKnown } from './buzzers-known';

// Une seule page, lue au montage : au-delà de 100 jingles, les suivants ne sont pas proposés (US-ANG-005 CA-15, voir DEBTS).
const JINGLE_LIMIT = 100;

// Les sons système et les jingles, déclenchables à tout moment pendant le pilotage (US-ANG-005 CA-11 à CA-19) : les sons système sont un broadcast, sans `targets` ;
// le jingle va à tous (« Tous », sans `targets`) ou aux seuls buzzers cochés (CA-16, CA-17).
// Après un envoi, le jingle choisi reste et rien n'est affiché, comme pour les sons système ; un refus du hub est dit par `Play` (`hubErrors$`).
@Component({
  selector: 'app-sound-panel',
  imports: [Icon],
  templateUrl: './sound-panel.html',
  styleUrl: './sound-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event.target)',
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class SoundPanel {
  protected readonly hub = inject(WebSocketService);
  private readonly toast = inject(ToastService);
  // La liste des buzzers n'est offerte qu'une fois connue (CA-13b, comme le lobby et le pilotage) : avant le premier sync elle vaut `[]`, ensuite elle peut être périmée.
  private readonly connectedBuzzers = inject(GameStateService).connectedBuzzers;
  private readonly buzzersKnown = injectBuzzersKnown();
  protected readonly buzzers = computed(() => (this.buzzersKnown() ? this.connectedBuzzers() : []));
  protected readonly jingles = toSignal(
    inject(SoundService).getAll({ limit: JINGLE_LIMIT }).pipe(
      map(({ data }) => data),
      catchError(() => {
        this.toast.error('Erreur lors du chargement');
        return of([]);
      }),
    ),
    { initialValue: [] },
  );
  protected readonly selectedId = signal<string | null>(null);
  // Le nom du jingle choisi, lu en entier sous la rangée (le select le coupe) ; vide tant qu'aucun n'est choisi.
  protected readonly chosenName = computed(() => this.jingles().find(jingle => jingle.id === this.selectedId())?.name ?? '');
  private readonly targetsToggle = viewChild.required<ElementRef<HTMLButtonElement>>('targetsToggle');
  private readonly targetsZone = viewChild.required<ElementRef<HTMLElement>>('targetsZone');
  protected readonly open = signal(false);
  protected readonly allTargeted = signal(true);
  // Les buzzers cochés ; un buzzer qui se déconnecte en sort (et n'y revient pas à sa reconnexion).
  protected readonly checked = linkedSignal<string[], string[]>({
    source: this.buzzers,
    computation: (connected, previous) => (previous?.value ?? []).filter(buzzer => connected.includes(buzzer)),
  });
  // Les buzzers cochés dans l'ordre de la liste, connectés à cet instant.
  private readonly targets = computed(() => this.buzzers().filter(buzzer => this.checked().includes(buzzer)));
  // Le libellé du bouton de ciblage : « Tous », ou le nombre de buzzers cochés (0 et 1 au singulier).
  protected readonly targetsLabel = computed(() => {
    if (this.allTargeted()) return 'Cibles : Tous';
    const count = this.targets().length;
    return `Cibles : ${count} buzzer${count > 1 ? 's' : ''}`;
  });
  protected readonly canSend = computed(() => this.selectedId() !== null && (this.allTargeted() || this.targets().length > 0));

  // Échap : le focus revient au bouton, la case qui l'avait n'existe plus. Un clic hors du bouton et de son popover ferme sans prendre le focus.
  protected onEscape(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.targetsToggle().nativeElement.focus();
  }

  protected onDocumentClick(target: EventTarget | null): void {
    if (this.open() && !(target instanceof Node && this.targetsZone().nativeElement.contains(target))) this.open.set(false);
  }

  protected toggleAll(checked: boolean): void {
    this.allTargeted.set(checked);
    if (checked) {
      this.checked.set([]);
    }
  }

  protected toggleBuzzer(buzzer: string): void {
    this.allTargeted.set(false);
    this.checked.update(list => (list.includes(buzzer) ? list.filter(other => other !== buzzer) : [...list, buzzer]));
  }

  protected play(sound_id: SystemSoundId): void {
    this.hub.send({ type: 'trigger_system_sound', sound_id });
  }

  protected sendJingle(): void {
    const sound_id = this.selectedId()!;
    if (this.allTargeted()) {
      this.hub.send({ type: 'play_sound', sound_id });
    } else {
      this.hub.send({ type: 'play_sound', sound_id, targets: this.targets() });
    }
  }
}
