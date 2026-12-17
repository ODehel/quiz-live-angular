import { GameState } from '../../core/game-state/game-state.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';

// L'état d'une tuile de la table (CA-77 à CA-80).
export type SeatKind = 'neutral' | 'offline';

// Une tuile de la table : le participant, son buzzer (sa couleur, CA-70) et ce qu'elle montre.
export interface Seat {
  order: number;
  name: string;
  initial: string;
  kind: SeatKind;
  // La ligne d'état ; `null` pour une tuile neutre.
  status: string | null;
}

// Les tuiles de la table, dans l'ordre des participants. `connected` : les ordres des participants dont le buzzer est assigné et connecté.
export function seatsOf(state: GameState, connected: readonly number[]): Seat[] {
  return state.participants.map(({ order, name }) => ({
    order,
    name,
    initial: initialOf(name),
    ...(connected.includes(order) ? { kind: 'neutral', status: null } : { kind: 'offline', status: 'Déconnecté' }),
  }));
}
