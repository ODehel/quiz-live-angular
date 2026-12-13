import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';
import { McqPlayerPill, PillPlayer } from './mcq-player-pill';

// La section des non-votants d'une MCQ corrigée (`.non-voters-section` de `mcq-closed`, CA-60). Elle ne lit rien.
@Component({
  selector: 'app-mcq-non-voters',
  imports: [Icon, McqPlayerPill],
  templateUrl: './mcq-non-voters.html',
  styleUrl: './mcq-non-voters.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'non-voters' },
})
export class McqNonVoters {
  readonly players = input.required<PillPlayer[]>();
  // « joueur » ou « joueurs », selon leur nombre.
  readonly unit = input.required<string>();
}
