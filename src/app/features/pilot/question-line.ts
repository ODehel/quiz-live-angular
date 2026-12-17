import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// Le bandeau d'état de la ligne de la question (CA-61, CA-76) : son texte, son ton (`primary` violet, `vivid` magenta, `done` vert) et une icône éventuelle.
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
})
export class QuestionLine {
  readonly title = input.required<string | null>();
  // Aucun bandeau : `null` (MCQ en `QUESTION_TITLE`, CA-61).
  readonly banner = input<QuestionBanner | null>(null);
}
