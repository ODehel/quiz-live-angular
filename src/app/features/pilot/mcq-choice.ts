import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Ce que montre la carte compacte d'un choix (CA-74) ; `McqControl` le calcule.
export interface ChoiceCard {
  letter: string;
  text: string;
  count: number;
  unit: string;
  fill: number;
  state: 'correct' | 'wrong' | undefined;
}

// La carte compacte d'un choix MCQ (`.choice` de `docs/quiz-buzzer-pilotage.html`) : lettre, texte, votes et barre. Elle ne lit rien.
@Component({
  selector: 'app-mcq-choice',
  imports: [Icon],
  templateUrl: './mcq-choice.html',
  styleUrl: './mcq-choice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'choice', '[attr.data-state]': 'card().state', '[attr.data-empty]': 'card().count === 0 || null' },
})
export class McqChoice {
  readonly card = input.required<ChoiceCard>();
}
