import { GameStatus } from './game-state.service';

// Où mène une partie pilotée : le lobby tant qu'elle est `PENDING`, le pilotage sinon (CA-8, CA-22, décisions #89 et #262).
// Lue par `noActiveGameGuard` et par le bouton « Reprendre le pilotage » de la bannière.
export function activeGameRoute(status: GameStatus | null): string {
  return status === 'PENDING' ? '/pilot/lobby' : '/pilot/play';
}
