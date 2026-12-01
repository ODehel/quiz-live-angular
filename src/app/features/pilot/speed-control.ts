import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Chrono } from './chrono';

@Component({
  selector: 'app-speed-control',
  imports: [Chrono],
  templateUrl: './speed-control.html',
  styleUrl: './speed-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpeedControl {
  protected readonly gameState = inject(GameStateService);
  readonly waiting = input(false);
  // La réponse attendue, chargée en arrière-plan par `Play` : `null` tant qu'elle est inconnue (chargement ou échec).
  readonly expectedAnswer = input<string | null>(null);
  readonly validateAnswer = output();
  readonly invalidateAnswer = output();
  readonly triggerNext = output();
  // `time_limit` arrive avec `question_open` ; `remaining_seconds`, de `buzz_unlocked`, remplace le temps de départ (#141).
  protected readonly chronoSeconds = computed(() => this.gameState.state().remainingSeconds ?? this.gameState.state().timeLimit);
}
