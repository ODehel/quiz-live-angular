import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { GameStatus } from '../../../core/game-state/game-state.service';

@Component({
    selector: 'app-status-badge',
    templateUrl: './status-badge.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatusBadge {
    readonly status = input.required<GameStatus>();
}
