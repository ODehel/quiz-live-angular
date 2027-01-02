import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { waitForFirstSync } from './first-sync';
import { GameStateService } from './game-state.service';

// Le lobby n'est plus pertinent une fois la partie démarrée : retour au pilotage (US-ANG-007 CA-2). Après un rechargement, la garde attend de savoir si elle l'est (décision #356).
// Sans partie active (aucune, `PENDING`, `COMPLETED`, `IN_ERROR`), la navigation passe : `activeGameGuard` tranche (CA-1, CA-3).
export const startedGameGuard: CanActivateFn = () => {
  const game = inject(GameStateService);
  const router = inject(Router);
  const decide = () => !game.isActive() || router.parseUrl('/pilot/play');
  return game.status() === null ? waitForFirstSync(game).then(decide) : decide();
};
