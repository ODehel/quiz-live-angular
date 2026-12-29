import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../icon/icon';

// Au-delà de ce nombre de caractères, le titre passe de 20 à 18 px (CA-73 : « environ 120 », seuil fixé par l'agent).
const LONG_TITLE = 120;

// Le bandeau d'état de la ligne de la question (CA-61, CA-76) : son texte, son ton (`primary` violet, `vivid` magenta, `done` vert) et une icône éventuelle.
export interface QuestionBanner {
  text: string;
  tone: 'primary' | 'vivid' | 'done';
  icon?: string;
}

// Les bandeaux que partagent le pilotage et l'aperçu d'une question (US-ANG-003 CA-52).
export const MCQ_OPEN_BANNER: QuestionBanner = { text: 'Vote en cours', tone: 'primary' };
export const MCQ_CORRECTED_BANNER: QuestionBanner = { text: 'Correction', tone: 'done', icon: 'check-circle' };
export const SPEED_WAITING_BANNER: QuestionBanner = { text: 'En attente du buzz', tone: 'vivid' };
export const SPEED_BUZZED_BANNER: QuestionBanner = { text: 'Buzz reçu', tone: 'vivid' };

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
