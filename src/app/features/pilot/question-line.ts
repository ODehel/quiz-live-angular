import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Le bandeau d'état de la ligne de la question (CA-61, CA-76) : son texte, son ton (`primary` violet, `vivid` magenta, `done` vert) et une icône éventuelle.
// Au-delà de ce nombre de caractères, le titre passe de 20 à 18 px (CA-73 : « environ 120 », seuil fixé par l'agent).
const LONG_TITLE = 120;

export interface QuestionBanner {
  text: string;
  tone: 'primary' | 'vivid' | 'done';
  icon?: string;
}

// La ligne de la question dans la bande du haut (`.question-line` de `docs/quiz-buzzer-pilotage.html`, CA-72) : le titre, puis le bandeau d'état.
// Elle ne lit rien : les scènes MCQ et SPEED lui donnent tout.
@Component({
  selector: 'app-question-line',
  imports: [Icon],
  templateUrl: './question-line.html',
  styleUrl: './question-line.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-long]': "long() || null" },
})
export class QuestionLine {
  readonly title = input.required<string | null>();
  // Aucun bandeau : `null` (MCQ en `QUESTION_TITLE`, CA-61).
  readonly banner = input<QuestionBanner | null>(null);
  protected readonly long = computed(() => (this.title()?.length ?? 0) > LONG_TITLE);
}
