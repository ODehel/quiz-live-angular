import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { MONOTONIC_CLOCK } from '../../core/clock/monotonic-clock';
import { TIMER } from '../../core/timer/timer';

const TICK_MS = 1000;

@Component({
  selector: 'app-chrono',
  templateUrl: './chrono.html',
  styleUrl: './chrono.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Chrono {
  private readonly clock = inject(MONOTONIC_CLOCK);
  private readonly timer = inject(TIMER);
  private alive = true;
  // Chaque départ du décompte a son numéro : un rendez-vous réservé par un décompte précédent ne compte plus.
  private run = 0;
  readonly seconds = input.required<number>();
  // Le temps total de la question (`time_limit`) : « / Ls » et la base de la barre (CA-54).
  readonly limit = input.required<number>();
  // Le hub dit seul quand le temps est écoulé (`timer_end`) : le chrono local ne fait que l'afficher.
  readonly ended = input(false);
  // Un buzzer tient la question SPEED : l'affichage se fige. À la reprise, le décompte repart de `seconds`.
  readonly paused = input(false);
  private readonly elapsedMs = signal(0);
  protected readonly remaining = computed(() => (this.ended() ? 0 : Math.max(0, Math.ceil(this.seconds() - this.elapsedMs() / 1000))));
  // La barre se vide avec le temps affiché, pas avec l'horloge : elle ne contredit jamais la valeur.
  protected readonly fill = computed(() => (this.remaining() / this.limit()) * 100);

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.alive = false));
    effect(() => {
      if (this.paused()) this.run++;
      else this.start();
    });
  }

  private start(): void {
    const run = ++this.run;
    const startedAt = this.clock.now();
    this.elapsedMs.set(0);
    this.tick(run, startedAt);
  }

  private tick(run: number, startedAt: number): void {
    this.timer.schedule(() => {
      if (!this.alive || run !== this.run) return;
      this.elapsedMs.set(this.clock.now() - startedAt);
      if (this.remaining() > 0) this.tick(run, startedAt);
    }, TICK_MS);
  }
}
