import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../icon/icon';

// Ce que montre la carte compacte d'un choix (CA-74) ; `McqControl` et l'aperçu d'une question le calculent.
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
  host: { 'data-testid': 'choice', '[attr.data-state]': 'card().state', '[attr.data-empty]': 'empty() || null' },
})
export class McqChoice {
  readonly card = input.required<ChoiceCard>();
  // Une carte sans vote est atténuée, sauf la bonne réponse, qui reste pleinement verte (CA-74).
  protected readonly empty = computed(() => this.card().count === 0 && this.card().state !== 'correct');
}
