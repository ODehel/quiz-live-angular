import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { waitForFirstSync } from './first-sync';
import { GameStateService } from './game-state.service';

// Le lobby et le pilotage ne s'ouvrent que pour une partie en cours. Un rechargement de la page repart d'un état vide : tant que rien n'est connu, le guard attend le premier
// `game_state_sync`, qui peut porter la partie démarrée et la reprend (décisions #346 et #195) ; sans réponse du hub sous 10 s, retour au dashboard.
export const activeGameGuard: CanActivateFn = () => {
  const game = inject(GameStateService);
  const router = inject(Router);
  const decide = () => game.isPiloting() || router.parseUrl('/dashboard');
  return game.status() === null ? waitForFirstSync(game).then(decide) : decide();
};
