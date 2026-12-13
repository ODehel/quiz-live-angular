import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

type DotState = 'completed' | 'current' | 'future';

const TYPE_ICONS = { MCQ: 'list', SPEED: 'zap' } as const;

// L'en-tête d'une question en jeu (US-ANG-008 CA-51, CA-52) : type, progression sur le quiz. Il ne lit rien : `Play` lui donne tout.
@Component({
  selector: 'app-pilot-header',
  imports: [Icon],
  templateUrl: './pilot-header.html',
  styleUrl: './pilot-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-type]': 'questionType()' },
})
export class PilotHeader {
  readonly questionType = input.required<'MCQ' | 'SPEED'>();
  readonly questionIndex = input.required<number>();
  readonly total = input.required<number | null>();
  protected readonly typeIcon = computed(() => TYPE_ICONS[this.questionType()]);
  // Une pastille par question du quiz, quel que soit leur nombre (choix d'Olivier) : jouées, en cours, à venir.
  protected readonly dots = computed(() =>
    Array.from({ length: this.total() ?? 0 }, (_, index): DotState => {
      if (index < this.questionIndex()) return 'completed';
      return index === this.questionIndex() ? 'current' : 'future';
    }),
  );
}
