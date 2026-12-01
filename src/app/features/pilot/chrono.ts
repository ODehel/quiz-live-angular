import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { MONOTONIC_CLOCK } from '../../core/clock/monotonic-clock';
import { TIMER } from '../../core/timer/timer';

const TICK_MS = 1000;

@Component({
  selector: 'app-chrono',
  template: '<span data-testid="chrono">{{ remaining() }} s</span>',
  styleUrl: './chrono.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Chrono {
  private readonly clock = inject(MONOTONIC_CLOCK);
  private readonly timer = inject(TIMER);
  private alive = true;
  readonly seconds = input.required<number>();
  // Le hub dit seul quand le temps est écoulé (`timer_end`) : le chrono local ne fait que l'afficher.
  readonly ended = input(false);
  private readonly startedAt = this.clock.now();
  private readonly elapsedMs = signal(0);
  protected readonly remaining = computed(() => (this.ended() ? 0 : Math.max(0, Math.ceil(this.seconds() - this.elapsedMs() / 1000))));

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.alive = false));
    this.tick();
  }

  private tick(): void {
    this.timer.schedule(() => {
      if (!this.alive) return;
      this.elapsedMs.set(this.clock.now() - this.startedAt);
      if (this.remaining() > 0) this.tick();
    }, TICK_MS);
  }
}
