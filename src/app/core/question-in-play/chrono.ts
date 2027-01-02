import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { MONOTONIC_CLOCK } from '../clock/monotonic-clock';
import { TIMER } from '../timer/timer';
import { Icon } from '../../shared/ui/icon/icon';
import { QuestionType } from '../questions/question.service';
import { QuestionStatus } from './question-status';

const TICK_MS = 1000;

// Ce que la jauge fait du temps : plein sans décompte avant les choix d'un MCQ (CA-55), décompte question ouverte (CA-54), figé au buzz et à la clôture (CA-56).
type Mode = 'ready' | 'running' | 'frozen';

const RUNNING_LABELS = { MCQ: 'Temps restant pour voter', SPEED: 'Temps restant avant fin de question' } as const;
const CLOSED_BADGES = { MCQ: 'VOTE CLÔTURÉ', SPEED: 'QUESTION CLOSE' } as const;

function modeOf(status: QuestionStatus): Mode {
  if (status === 'QUESTION_TITLE') return 'ready';
  return status === 'QUESTION_OPEN' ? 'running' : 'frozen';
}

@Component({
  selector: 'app-chrono',
  imports: [Icon],
  templateUrl: './chrono.html',
  styleUrl: './chrono.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-type]': 'questionType()', '[attr.data-frozen]': "mode() === 'frozen' || null" },
})
export class Chrono {
  private readonly clock = inject(MONOTONIC_CLOCK);
  private readonly timer = inject(TIMER);
  private alive = true;
  // Le dernier temps donné par le hub : il dit si un nouveau est arrivé, ce qu'un changement de statut seul ne dit pas.
  private given: number | null = null;
  // Chaque départ du décompte a son numéro : un rendez-vous réservé par un décompte précédent ne compte plus.
  private run = 0;
  // Le seul rendez-vous en attente : un nouveau décompte, une suspension ou la destruction l'annulent au lieu de le laisser s'éteindre seul.
  private cancelWait: () => void = () => undefined;
  readonly seconds = input.required<number>();
  // Le temps total de la question (`time_limit`) : « / Ls » et la base de la barre (CA-54).
  readonly limit = input.required<number>();
  readonly questionType = input.required<QuestionType>();
  // Le statut de la question dit ce que fait la jauge. À la reprise d'un buzz, le décompte repart de `seconds`.
  readonly status = input.required<QuestionStatus>();
  // Le hub dit seul quand le temps est écoulé (`timer_end`) : le chrono local ne fait que l'afficher.
  readonly ended = input(false);
  protected readonly mode = computed(() => modeOf(this.status()));
  private readonly elapsedMs = signal(0);
  // Une jauge née figée (question ouverte avant elle) n'a montré aucun temps : elle n'en invente pas (CA-56).
  private readonly counted = signal(false);
  // Le temps compté depuis `seconds`, à zéro dès que le hub le dit.
  private readonly left = computed(() => (this.ended() ? 0 : Math.max(0, Math.ceil(this.seconds() - this.elapsedMs() / 1000))));
  protected readonly remaining = computed(() => (this.mode() === 'frozen' && !this.counted() ? null : this.left()));
  // La barre se vide avec le temps affiché, pas avec l'horloge : elle ne contredit jamais la valeur.
  protected readonly fill = computed(() => ((this.remaining() ?? 0) / this.limit()) * 100);
  protected readonly label = computed(() => (this.mode() === 'frozen' ? 'Chrono' : RUNNING_LABELS[this.questionType()]));
  protected readonly badge = computed(() => {
    if (this.status() === 'QUESTION_BUZZED') return { icon: 'pause', text: 'GELÉ AU BUZZ' };
    return this.status() === 'QUESTION_CLOSED' ? { icon: 'lock', text: CLOSED_BADGES[this.questionType()] } : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.alive = false;
      this.cancelWait();
    });
    effect(() => {
      const mode = this.mode();
      // Un nouveau temps du hub (`buzz_unlocked`, `timer_tick`, sync) remet le décompte à zéro : il repart de cette valeur (CA-11).
      const renewed = this.seconds() !== this.given;
      this.given = this.seconds();
      this.cancelWait();
      if (mode === 'running') return this.start();
      this.run++;
      // Avant les choix, la jauge est pleine, même quand elle a montré la question précédente sans être démontée (CA-55).
      // Figée, elle garde le temps compté, sauf si le hub dit ce qui reste (resynchronisation après une coupure, décision #350).
      if (mode === 'ready' || renewed) this.elapsedMs.set(0);
    });
  }

  private start(): void {
    const run = ++this.run;
    const startedAt = this.clock.now();
    this.counted.set(true);
    this.elapsedMs.set(0);
    this.tick(run, startedAt);
  }

  private tick(run: number, startedAt: number): void {
    this.cancelWait = this.timer.schedule(() => {
      if (!this.alive || run !== this.run) return;
      this.elapsedMs.set(this.clock.now() - startedAt);
      if (this.left() > 0) this.tick(run, startedAt);
    }, TICK_MS);
  }
}
