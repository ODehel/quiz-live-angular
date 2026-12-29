import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Chrono } from '../../core/question-in-play/chrono';
import { PilotHeader } from '../../core/question-in-play/pilot-header';
import { QuestionType } from '../../core/questions/question.service';
import { CHOICE_LETTERS } from '../../shared/domain/choice-letters/choice-letters';
import { unitOf } from '../../shared/format/plural';
import { ChoiceCard, McqChoice } from '../../shared/ui/mcq-choice/mcq-choice';
import { MCQ_OPEN_BANNER, QuestionLine } from '../../shared/ui/question-line/question-line';

// La question telle que le formulaire la tient, valide ou non.
export interface QuestionDraft {
  type: QuestionType;
  theme: string | null;
  title: string;
  choices: readonly string[];
  // `null` tant qu'aucune bonne réponse n'est cochée.
  correctIndex: number | null;
  answer: string;
  timeLimit: number;
  points: number;
  hasImage: boolean;
  hasAudio: boolean;
}

// L'aperçu d'une question telle que le pilotage la montrera (US-ANG-003 CA-52 à CA-57), avec les composants du pilotage :
// il ne peut pas s'en écarter. Rien d'une partie n'y est inventé : ni vote, ni temps écoulé, ni joueur.
@Component({
  selector: 'app-question-preview',
  imports: [Chrono, McqChoice, PilotHeader, QuestionLine],
  templateUrl: './question-preview.html',
  styleUrl: './question-preview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionPreview {
  readonly question = input.required<QuestionDraft>();
  protected readonly banner = MCQ_OPEN_BANNER;
  protected readonly cards = computed((): ChoiceCard[] =>
    this.question().choices.map((text, index) => ({ letter: CHOICE_LETTERS[index], text, count: 0, unit: unitOf(0, 'vote'), fill: 0, state: undefined })));
}
