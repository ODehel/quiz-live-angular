import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GameStatus } from '../../../core/game-state/game-state.service';

// Exhaustif par le type : un nouveau statut ne compile pas sans libellé.
const STATUS_LABELS: Record<GameStatus, string> = {
    PENDING: 'En attente',
    OPEN: 'En cours',
    QUESTION_TITLE: 'En cours',
    QUESTION_OPEN: 'En cours',
    QUESTION_BUZZED: 'En cours',
    QUESTION_CLOSED: 'En cours',
    COMPLETED: 'Terminée',
    IN_ERROR: 'En erreur'
};

@Component({
    selector: 'app-status-badge',
    templateUrl: './status-badge.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatusBadge {
    readonly status = input.required<GameStatus>();
    protected readonly label = computed(() => STATUS_LABELS[this.status()]);
}
