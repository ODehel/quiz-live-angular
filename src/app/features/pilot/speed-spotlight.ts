import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Le spotlight de la scène SPEED (CA-67, CA-68) : le buzzeur pendant la décision, puis le gagnant, ou personne.
export type Spotlight =
  | { kind: 'buzz'; order: number; eyebrow: string; initial: string; name: string; rank: string | null; score: number; gain: number | null; hint: boolean }
  | { kind: 'winner'; order: number; initial: string; name: string; points: number }
  | { kind: 'nobody' };

@Component({
  selector: 'app-speed-spotlight',
  imports: [Icon],
  templateUrl: './speed-spotlight.html',
  styleUrl: './speed-spotlight.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'spotlight', '[attr.data-kind]': 'spotlight().kind', '[attr.data-buzzer]': 'buzzer()' },
})
export class SpeedSpotlight {
  readonly spotlight = input.required<Spotlight>();
  // Le buzzer du joueur montré, qui donne sa couleur au spotlight (CA-70).
  protected readonly buzzer = computed(() => {
    const shown = this.spotlight();
    return shown.kind === 'nobody' ? null : shown.order;
  });
}
