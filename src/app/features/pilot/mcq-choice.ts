import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';
import { McqPlayerPill, PillPlayer } from './mcq-player-pill';

// Ce que montre la carte d'un choix (CA-57, CA-58) ; `McqControl` le calcule.
export interface ChoiceCard {
  letter: string;
  text: string;
  count: number;
  unit: string;
  fill: number;
  voters: PillPlayer[];
  state: 'correct' | 'wrong' | undefined;
}

// La carte d'un choix MCQ (`.choice-card` des maquettes) : lettre, texte, votes, barre et pastilles des votants. Elle ne lit rien.
@Component({
  selector: 'app-mcq-choice',
  imports: [Icon, McqPlayerPill],
  templateUrl: './mcq-choice.html',
  styleUrl: './mcq-choice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'choice', '[attr.data-state]': 'card().state', '[attr.data-empty]': 'card().voters.length === 0 || null' },
})
export class McqChoice {
  readonly card = input.required<ChoiceCard>();
}
