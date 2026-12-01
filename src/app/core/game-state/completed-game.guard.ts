import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { GameStateService } from './game-state.service';

// Ouvre l'écran des résultats finaux seulement pour une partie terminée ; sinon retour au dashboard (comportement non spécifié par le CDC, décision #173).
export const completedGameGuard: CanActivateFn = () =>
  inject(GameStateService).status() === 'COMPLETED' || inject(Router).parseUrl('/dashboard');
