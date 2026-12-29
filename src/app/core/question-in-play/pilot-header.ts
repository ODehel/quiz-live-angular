import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { questionPosition } from '../game-state/question-progress';
import { Icon } from '../../shared/ui/icon/icon';
import { QuestionType } from '../questions/question.service';
import { QUESTION_TYPE_ICONS } from '../questions/question-type-icon';
import { QuestionStatus } from './question-status';

type DotState = 'completed' | 'current' | 'future';

// L'en-tête d'une question en jeu (US-ANG-008 CA-51, CA-52) : type, thème, correction, progression sur le quiz, points. Il ne lit rien : `Play` lui donne tout.
@Component({
  selector: 'app-pilot-header',
  imports: [Icon],
  templateUrl: './pilot-header.html',
  styleUrl: './pilot-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-type]': 'questionType()', '[attr.data-corrected]': 'corrected() || null' },
})
export class PilotHeader {
  readonly questionType = input.required<QuestionType>();
  // `null` : une question hors d'un quiz (l'aperçu du formulaire, US-ANG-003 CA-52), sans progression à montrer.
  readonly questionIndex = input.required<number | null>();
  readonly total = input.required<number | null>();
  // Thème et points sont lus du hub par `Play` : `null` tant qu'ils sont inconnus (lecture en cours ou échec, CA-53), rien n'est alors affiché.
  readonly theme = input<string | null>(null);
  readonly points = input<number | null>(null);
  readonly status = input.required<QuestionStatus>();
  // La question est corrigée (`QUESTION_CLOSED`) : liseré vert et tag « Corrigée » (CA-52).
  protected readonly corrected = computed(() => this.status() === 'QUESTION_CLOSED');
  // La pastille de la question en cours pulse pendant le titre et le décompte, et se fige avec la question, au buzz comme à la clôture (CA-51).
  protected readonly pulsing = computed(() => this.status() === 'QUESTION_TITLE' || this.status() === 'QUESTION_OPEN');
  protected readonly typeIcon = computed(() => QUESTION_TYPE_ICONS[this.questionType()]);
  // Même règle que la bannière du dashboard (`questionProgress`) : `null`, donc `—` seul, sans pastilles, tant que le total est inconnu.
  // Une pastille par question du quiz, quel que soit leur nombre (choix d'Olivier) : jouées, en cours, à venir.
  protected readonly position = computed(() => {
    const questionIndex = this.questionIndex();
    const position = questionIndex === null ? null : questionPosition(questionIndex, this.total());
    if (position === null) return null;
    const dots = Array.from({ length: position.total }, (_, index): DotState => {
      if (index < position.number - 1) return 'completed';
      return index === position.number - 1 ? 'current' : 'future';
    });
    return { ...position, dots };
  });
}
