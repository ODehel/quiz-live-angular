import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Icon } from '../../shared/ui/icon/icon';
import { injectBuzzersKnown } from './buzzers-known';
import { TableSeat } from './table-seat';
import { tableMetaOf } from './table-meta';
import { Seat, SeatKind, seatsOf } from './table-seats';

// La légende des états (`legend` de chaque état de la maquette), dans son ordre ; une tuile neutre n'y figure pas (CA-77).
const LEGEND: [SeatKind, string][] = [
  ['voted', 'a voté (lettre + temps)'],
  ['waiting', 'en attente'],
  ['correct', 'juste'],
  ['wrong', 'faux'],
  ['novote', 'pas voté'],
  ['ready', 'prêt'],
  ['buzzed', 'a buzzé'],
  ['locked', 'bloqué'],
  ['invalidated', 'invalidé'],
  ['won', 'gagnant'],
  ['offline', 'déconnecté'],
];

// L'angle de la tuile de rang `index` sur l'ovale par défaut (`defaultLayout` de la maquette, CA-82) : la première en haut, puis dans le sens
// des aiguilles d'une montre. La feuille en tire la position, en proportion de la largeur et de la hauteur du plan.
const round = (value: number): number => Math.round(value * 1000) / 1000;
function placeOf(seat: Seat, index: number, count: number) {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  return { seat, cos: round(Math.cos(angle)), sin: round(Math.sin(angle)) };
}

// La table vue de dessus (`.panel` et `.plan` de `docs/quiz-buzzer-pilotage.html`, CA-77 à CA-80) : un participant par tuile, lecture seule.
@Component({
  selector: 'app-pilot-table',
  imports: [Icon, TableSeat],
  templateUrl: './pilot-table.html',
  styleUrl: './pilot-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PilotTable {
  private readonly gameState = inject(GameStateService);
  private readonly buzzersKnown = injectBuzzersKnown();
  private readonly connected = computed(() => this.gameState.connectedParticipants().map(({ order }) => order));
  // Les points de la question en cours, lus du hub par `Play` (CA-53) : le gain potentiel du buzzeur (CA-79), absent tant qu'ils sont inconnus.
  readonly points = input<number | null>(null);
  // Le plan est verrouillé à chaque ouverture de l'écran ; « Déplacer » le déverrouille, « Terminer » le reverrouille (CA-81). Jamais gardé.
  protected readonly editing = signal(false);
  protected readonly seats = computed(() => seatsOf(this.gameState.state(), this.connected(), this.buzzersKnown(), this.points()));
  protected readonly places = computed(() => this.seats().map((seat, index, seats) => placeOf(seat, index, seats.length)));
  // Seuls les états visibles ; « a buzzé » prend la couleur du buzzeur (`legend` de « SPEED · buzz reçu »).
  protected readonly legend = computed(() => {
    const seats = this.seats();
    return LEGEND.flatMap(([kind, label]) => {
      const seat = seats.find(candidate => candidate.kind === kind);
      return seat === undefined ? [] : [{ kind, label, buzzer: kind === 'buzzed' ? seat.order : null }];
    });
  });
  protected readonly meta = computed(() => tableMetaOf(this.gameState.state(), this.seats(), this.connected(), this.buzzersKnown()));
}
