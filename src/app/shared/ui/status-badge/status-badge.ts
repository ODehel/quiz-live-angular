import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GameStatus } from '../../../core/game-state/game-state.service';

function statusLabel(status: GameStatus): string {
    switch (status) {
        case 'PENDING':
            return 'En attente';
        case 'COMPLETED':
            return 'Terminée';
        case 'IN_ERROR':
            return 'En erreur';
        default:
            return 'En cours';
    }
}

@Component({
    selector: 'app-status-badge',
    templateUrl: './status-badge.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatusBadge {
    readonly status = input.required<GameStatus>();
    protected readonly label = computed(() => statusLabel(this.status()));
}
