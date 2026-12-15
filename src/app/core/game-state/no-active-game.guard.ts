import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { activeGameRoute } from './active-game-route';
import { GameInProgress } from './game-in-progress';
import { GameStateService } from './game-state.service';

// Pas de redirection en « Déconnecté » : aucune partie n'est connue (CA-29).
export const noActiveGameGuard: CanActivateFn = () => {
  if (!inject(GameInProgress).isActive())
    return true;

  return inject(Router).parseUrl(activeGameRoute(inject(GameStateService).status()));
};
