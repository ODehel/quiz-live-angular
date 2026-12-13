import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Ce que montrent les statistiques de la correction (CA-60) ; `McqControl` le calcule du résumé du hub.
export interface CorrectionStats {
  answer: { text: string; letter: string } | null;
  right: number;
  // « joueur » et « a », ou « joueurs » et « ont », selon `right` (CA-60).
  rightUnit: string;
  rightVerb: string;
  total: number;
  points: number;
  rate: string;
  voted: number;
}

// Les trois cartes de la correction MCQ (`.correction-stats` de `mcq-closed`) : bonne réponse, points distribués, taux de réussite. Elles ne lisent rien.
@Component({
  selector: 'app-mcq-correction-stats',
  imports: [Icon],
  templateUrl: './mcq-correction-stats.html',
  styleUrl: './mcq-correction-stats.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'correction-stats' },
})
export class McqCorrectionStats {
  readonly correction = input.required<CorrectionStats>();
  // Les points de la question (CA-53) : `null` tant qu'ils sont inconnus, le détail des points distribués est alors absent.
  readonly points = input.required<number | null>();
}
