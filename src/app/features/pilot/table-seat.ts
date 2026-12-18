import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';
import { Seat, SeatKind } from './table-seats';

// L'icône de la ligne d'état (`seatHtml` de la maquette) : déconnecté (CA-80), prêt et bloqué (CA-79) ; aucune pour les autres états.
const ICONS: Partial<Record<SeatKind, string>> = { offline: 'wifi-off', ready: 'circle-dot', locked: 'lock' };

// Une tuile de la table (`.seat` de `docs/quiz-buzzer-pilotage.html`, CA-77) : avatar à l'initiale dans la couleur du buzzer, nom, ligne d'état.
// Elle ne lit rien : la table lui donne tout et la place.
@Component({
  selector: 'app-table-seat',
  imports: [Icon],
  templateUrl: './table-seat.html',
  styleUrl: './table-seat.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'seat', '[attr.data-kind]': 'seat().kind', '[attr.data-buzzer]': 'seat().order', '[class.editing]': 'editing()' },
})
export class TableSeat {
  readonly seat = input.required<Seat>();
  // Le plan est déverrouillé (CA-81) : la tuile montre sa poignée à la place du badge, pleinement visible, sans animation.
  readonly editing = input(false);
  protected readonly icon = computed(() => ICONS[this.seat().kind] ?? null);
}
