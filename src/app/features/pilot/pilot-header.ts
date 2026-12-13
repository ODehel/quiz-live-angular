import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { questionPosition } from '../../core/game-state/question-progress';
import { Icon } from '../../shared/ui/icon/icon';
import { QuestionStatus } from './question-status';

type DotState = 'completed' | 'current' | 'future';

const TYPE_ICONS = { MCQ: 'list', SPEED: 'zap' } as const;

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
  readonly questionType = input.required<'MCQ' | 'SPEED'>();
  readonly questionIndex = input.required<number>();
  readonly total = input.required<number | null>();
  // Thème et points sont lus du hub par `Play` : `null` tant qu'ils sont inconnus (lecture en cours ou échec, CA-53), rien n'est alors affiché.
  readonly theme = input<string | null>(null);
  readonly points = input<number | null>(null);
  readonly status = input.required<QuestionStatus>();
  // La question est corrigée (`QUESTION_CLOSED`) : liseré vert et tag « Corrigée » (CA-52).
  protected readonly corrected = computed(() => this.status() === 'QUESTION_CLOSED');
  protected readonly typeIcon = computed(() => TYPE_ICONS[this.questionType()]);
  // Même règle que la bannière du dashboard (`questionProgress`) : `null`, donc `—` seul, tant que le total est inconnu.
  protected readonly position = computed(() => questionPosition(this.questionIndex(), this.total()));
  // Une pastille par question du quiz, quel que soit leur nombre (choix d'Olivier) : jouées, en cours, à venir.
  protected readonly dots = computed(() =>
    Array.from({ length: this.total() ?? 0 }, (_, index): DotState => {
      if (index < this.questionIndex()) return 'completed';
      return index === this.questionIndex() ? 'current' : 'future';
    }),
  );
}
