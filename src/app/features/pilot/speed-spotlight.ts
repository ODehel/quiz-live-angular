import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Le spotlight de la scène SPEED (CA-67, CA-68) : le buzzeur pendant la décision, puis le gagnant, ou personne.
export type Spotlight =
  | { kind: 'buzz'; eyebrow: string; initial: string; name: string; rank: string | null; score: number; gain: number | null; hint: boolean }
  | { kind: 'winner'; initial: string; name: string; points: number }
  | { kind: 'nobody' };

@Component({
  selector: 'app-speed-spotlight',
  imports: [Icon],
  templateUrl: './speed-spotlight.html',
  styleUrl: './speed-spotlight.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'spotlight', '[attr.data-kind]': 'spotlight().kind' },
})
export class SpeedSpotlight {
  readonly spotlight = input.required<Spotlight>();
}
