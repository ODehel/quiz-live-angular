import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GameStatus } from '../../../core/game-state/game-state.service';

// Exhaustif par le type : un nouveau statut ne compile pas sans libellé ni couleur.
const STATUS_APPEARANCES: Record<GameStatus, { label: string; tone: string }> = {
    PENDING: { label: 'En attente', tone: 'tone-warning' },
    OPEN: { label: 'En cours', tone: 'tone-info' },
    QUESTION_TITLE: { label: 'En cours', tone: 'tone-info' },
    QUESTION_OPEN: { label: 'En cours', tone: 'tone-info' },
    QUESTION_BUZZED: { label: 'En cours', tone: 'tone-info' },
    QUESTION_CLOSED: { label: 'En cours', tone: 'tone-info' },
    COMPLETED: { label: 'Terminée', tone: 'tone-success' },
    IN_ERROR: { label: 'En erreur', tone: 'tone-danger' }
};

@Component({
    selector: 'app-status-badge',
    templateUrl: './status-badge.html',
    styleUrl: './status-badge.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatusBadge {
    readonly status = input.required<GameStatus>();
    protected readonly appearance = computed(() => STATUS_APPEARANCES[this.status()]);
}
