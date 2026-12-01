import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';

@Component({
  selector: 'app-mcq-control',
  templateUrl: './mcq-control.html',
  styleUrl: './mcq-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class McqControl {
  protected readonly gameState = inject(GameStateService);
  readonly waiting = input(false);
  readonly triggerChoices = output();
}
