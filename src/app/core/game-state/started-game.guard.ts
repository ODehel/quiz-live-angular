import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { GameStateService } from './game-state.service';

// Le lobby n'est plus pertinent une fois la partie démarrée : retour au pilotage (US-ANG-007 CA-2).
// Sans partie active (aucune, `PENDING`, `COMPLETED`, `IN_ERROR`), la navigation passe : `activeGameGuard` tranche (CA-1, CA-3).
export const startedGameGuard: CanActivateFn = () =>
  !inject(GameStateService).isActive() || inject(Router).parseUrl('/pilot/play');
