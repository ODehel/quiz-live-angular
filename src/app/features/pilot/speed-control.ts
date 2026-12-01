import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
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
}
