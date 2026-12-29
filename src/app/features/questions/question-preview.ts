import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { Chrono } from '../../core/question-in-play/chrono';
import { PilotHeader } from '../../core/question-in-play/pilot-header';
import { QuestionStatus } from '../../core/question-in-play/question-status';
import { QuestionType } from '../../core/questions/question.service';
import { CHOICE_LETTERS } from '../../shared/domain/choice-letters/choice-letters';
import { unitOf } from '../../shared/format/plural';
import { ChoiceCard, McqChoice } from '../../shared/ui/mcq-choice/mcq-choice';
import { MCQ_CORRECTED_BANNER, MCQ_OPEN_BANNER, QuestionLine, SPEED_BUZZED_BANNER, SPEED_WAITING_BANNER } from '../../shared/ui/question-line/question-line';
import { Icon } from '../../shared/ui/icon/icon';
import { SpeedAnswer } from '../../shared/ui/speed-answer/speed-answer';
import { cleanedTitle } from './question-fields';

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

// Un texte de la question, ou ce qui en tient lieu tant qu'il n'est pas écrit (CA-56).
interface PreviewText {
  text: string;
  pending: boolean;
}

function textOr(text: string, standIn: string): PreviewText {
  return text === '' ? { text: standIn, pending: true } : { text, pending: false };
}

// L'aperçu d'une question telle que le pilotage la montrera (US-ANG-003 CA-52 à CA-57), avec les composants du pilotage :
// il ne peut pas s'en écarter. Rien d'une partie n'y est inventé : ni vote, ni temps écoulé, ni joueur.
@Component({
  selector: 'app-question-preview',
  imports: [Chrono, Icon, McqChoice, PilotHeader, QuestionLine, SpeedAnswer],
  templateUrl: './question-preview.html',
  styleUrl: './question-preview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'region', 'aria-labelledby': 'question-preview-title', 'data-testid': 'question-preview', '[attr.data-type]': 'question().type' },
})
export class QuestionPreview {
  readonly question = input.required<QuestionDraft>();
  protected readonly speed = computed(() => this.question().type === 'SPEED');
  protected readonly modes = computed(() => (this.speed() ? { before: 'Avant buzz', after: 'Après buzz' } : { before: 'Question', after: 'Correction' }));
  // Le second état de la bascule : la correction d'un MCQ, le buzz d'une SPEED. Il reste choisi quand le type change.
  protected readonly after = signal(false);
  // Avant, `QUESTION_TITLE` : la jauge pleine, à l'arrêt, sans décompte (US-ANG-008 CA-55).
  protected readonly status = computed((): QuestionStatus => {
    if (!this.after()) return 'QUESTION_TITLE';
    return this.speed() ? 'QUESTION_BUZZED' : 'QUESTION_CLOSED';
  });
  protected readonly banner = computed(() => {
    if (this.speed()) return this.after() ? SPEED_BUZZED_BANNER : SPEED_WAITING_BANNER;
    return this.after() ? MCQ_CORRECTED_BANNER : MCQ_OPEN_BANNER;
  });
  // Aucune bonne réponse cochée : la correction n'a rien à montrer, et ne condamne aucun choix.
  protected readonly noCorrect = computed(() => !this.speed() && this.after() && this.question().correctIndex === null);
  // Les textes tels que le hub les gardera (CA-26), pas tels qu'ils sont frappés.
  protected readonly title = computed(() => textOr(cleanedTitle(this.question().title), 'L\'énoncé s\'affichera ici'));
  protected readonly answer = computed(() => textOr(this.question().answer.trim(), 'La réponse s\'affichera ici'));
  protected readonly cards = computed((): { card: ChoiceCard; pending: boolean }[] =>
    this.question().choices.map((choice, index) => {
      const { text, pending } = textOr(choice.trim(), `Choix ${index + 1}`);
      return { card: { letter: CHOICE_LETTERS[index], text, count: 0, unit: unitOf(0, 'vote'), fill: 0, state: this.stateOf(index) }, pending };
    }));
  protected readonly media = computed(() => {
    const { hasImage, hasAudio } = this.question();
    return [...(hasImage ? [{ icon: 'image', text: 'Avec image' }] : []), ...(hasAudio ? [{ icon: 'music', text: 'Avec son' }] : [])];
  });

  private stateOf(index: number): ChoiceCard['state'] {
    const { correctIndex } = this.question();
    if (!this.after() || correctIndex === null) return undefined;
    return index === correctIndex ? 'correct' : 'wrong';
  }
}
