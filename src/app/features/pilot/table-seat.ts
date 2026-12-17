import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';
import { Seat } from './table-seats';

// Une tuile de la table (`.seat` de `docs/quiz-buzzer-pilotage.html`, CA-77) : avatar à l'initiale dans la couleur du buzzer, nom, ligne d'état.
// Elle ne lit rien : la table lui donne tout et la place.
@Component({
  selector: 'app-table-seat',
  imports: [Icon],
  templateUrl: './table-seat.html',
  styleUrl: './table-seat.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'seat', '[attr.data-kind]': 'seat().kind', '[attr.data-buzzer]': 'seat().order' },
})
export class TableSeat {
  readonly seat = input.required<Seat>();
}
