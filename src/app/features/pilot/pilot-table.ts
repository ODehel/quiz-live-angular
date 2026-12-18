import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { Icon } from '../../shared/ui/icon/icon';
import { injectBuzzersKnown } from './buzzers-known';
import { KeptLayout } from './kept-layout';
import { TableSeat } from './table-seat';
import { tableMetaOf } from './table-meta';
import { PLAN_TOP, SEAT, keptPlace, ovalPlace, pixelPlace, positionOf, snapWithin } from './seat-layout';
import { SeatKind, seatsOf } from './table-seats';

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

// Une tuile en cours de glisser : son buzzer, le point où le pointeur l'a saisie, le plan mesuré à la saisie et sa place, en pixels depuis
// le coin haut gauche du plan.
interface Drag {
  order: number;
  // Le pointeur qui tient la tuile : tout autre est ignoré jusqu'au lâcher.
  pointerId: number;
  // Le pointeur a quitté le carré d'aimant de la saisie : un simple clic ne déplace rien et ne garde rien.
  moved: boolean;
  order2?: never;
  dx: number;
  dy: number;
  plan: DOMRect;
  startX: number;
  startY: number;
  x: number;
  y: number;
}

// La table vue de dessus (`.panel` et `.plan` de `docs/quiz-buzzer-pilotage.html`, CA-77 à CA-82) : un participant par tuile, que le maître
// peut glisser une fois le plan déverrouillé ; rien n'est envoyé au hub, la disposition est gardée dans le navigateur (`KeptLayout`).
@Component({
  selector: 'app-pilot-table',
  imports: [Icon, TableSeat],
  templateUrl: './pilot-table.html',
  styleUrl: './pilot-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:pointermove)': 'move($event)', '(document:pointerup)': 'drop($event)', '(document:pointercancel)': 'drop($event)' },
})
export class PilotTable {
  private readonly gameState = inject(GameStateService);
  private readonly buzzersKnown = injectBuzzersKnown();
  private readonly connected = computed(() => this.gameState.connectedParticipants().map(({ order }) => order));
  // Les points de la question en cours, lus du hub par `Play` (CA-53) : le gain potentiel du buzzeur (CA-79), absent tant qu'ils sont inconnus.
  readonly points = input<number | null>(null);
  // Le plan est verrouillé à chaque ouverture de l'écran ; « Déplacer » le déverrouille, « Terminer » le reverrouille (CA-81). Jamais gardé.
  protected readonly editing = signal(false);
  // La taille d'une tuile et la marge du haut, posées sur le plan pour les feuilles.
  protected readonly seatSize = SEAT;
  protected readonly planTop = PLAN_TOP;
  protected readonly seats = computed(() => seatsOf(this.gameState.state(), this.connected(), this.buzzersKnown(), this.points()));
  private readonly layout = inject(KeptLayout);
  private readonly plan = viewChild.required<ElementRef<HTMLElement>>('plan');
  private readonly drag = signal<Drag | null>(null);
  protected readonly dragged = computed(() => this.drag()?.order ?? null);
  protected readonly places = computed(() => {
    const drag = this.drag();
    const kept = this.layout.positions();
    return this.seats().map((seat, index, seats) => {
      if (drag?.order === seat.order) return { seat, place: pixelPlace(drag.x, drag.y) };
      const position = kept[seat.order];
      return { seat, place: position === undefined ? ovalPlace(index, seats.length) : keptPlace(position) };
    });
  });
  // Seuls les états visibles ; « a buzzé » prend la couleur du buzzeur (`legend` de « SPEED · buzz reçu »).
  protected readonly legend = computed(() => {
    const seats = this.seats();
    return LEGEND.flatMap(([kind, label]) => {
      const seat = seats.find(candidate => candidate.kind === kind);
      return seat === undefined ? [] : [{ kind, label, buzzer: kind === 'buzzed' ? seat.order : null }];
    });
  });
  protected readonly meta = computed(() => tableMetaOf(this.gameState.state(), this.seats(), this.connected(), this.buzzersKnown()));

  // Le glisser (`pointerdown`, `pointermove` de la maquette, CA-81), plan déverrouillé seulement : la tuile suit le pointeur, aimantée
  // sur 10 px, sans sortir du plan. Événements pointeur : la souris comme le tactile. La tuile capture le pointeur qui la saisit
  // (`setPointerCapture` de la maquette) : relâché hors de la fenêtre, il est encore lâché.
  protected grab(event: PointerEvent, order: number): void {
    if (!this.editing() || this.drag() !== null) return;
    const seat = event.currentTarget as HTMLElement;
    seat.setPointerCapture(event.pointerId);
    const tile = seat.getBoundingClientRect();
    const plan = this.plan().nativeElement.getBoundingClientRect();
    this.drag.set({
      order,
      pointerId: event.pointerId,
      moved: false,
      dx: event.clientX - tile.left,
      dy: event.clientY - tile.top,
      plan,
      x: tile.left - plan.left,
      y: tile.top - plan.top,
      startX: tile.left - plan.left,
      startY: tile.top - plan.top,
    });
  }

  protected move(event: PointerEvent): void {
    const drag = this.drag();
    if (drag === null || event.pointerId !== drag.pointerId) return;
    const { plan } = drag;
    const next = snapWithin(event.clientX - plan.left - drag.dx, event.clientY - plan.top - drag.dy, plan.width, plan.height);
    const start = snapWithin(drag.startX, drag.startY, plan.width, plan.height);
    this.drag.set({ ...drag, ...next, moved: drag.moved || next.x !== start.x || next.y !== start.y });
  }

  // Lâchée (`pointerup`) ou interrompue par le système (`pointercancel`), la tuile garde sa place ; si elle a bougé, toutes les tuiles du plan
  // sont gardées dans le navigateur à leur place du moment, en proportion du plan (`pointerup` de la maquette, CA-82) ; un simple clic ne
  // garde rien, l'ovale par défaut reste suivi.
  protected drop(event: PointerEvent): void {
    const drag = this.drag();
    if (drag === null || event.pointerId !== drag.pointerId) return;
    if (!drag.moved) {
      this.drag.set(null);
      return;
    }
    const dropped = this.places().map(({ seat, place }) => [seat.order, positionOf(place, drag.plan.width, drag.plan.height)]);
    this.drag.set(null);
    this.layout.keep(Object.fromEntries(dropped));
  }
}
