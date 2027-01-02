import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { WebSocketService } from '../websocket/websocket.service';
import { activeGameRoute } from './active-game-route';
import { waitForFirstSync } from './first-sync';
import { GameInProgress } from './game-in-progress';
import { GameStateService } from './game-state.service';

// Pas de redirection en « Déconnecté » : aucune partie n'est connue (CA-29), et aucun sync ne viendra la dire.
// Un rechargement de la page repart d'un état vide : tant que rien n'est connu, la garde attend le premier `game_state_sync` (décision #356) ;
// sans réponse du hub sous 10 s, la page de contenu s'ouvre.
export const noActiveGameGuard: CanActivateFn = () => {
  const game = inject(GameStateService);
  const gameInProgress = inject(GameInProgress);
  const router = inject(Router);
  const decide = () => !gameInProgress.isActive() || router.parseUrl(activeGameRoute(game.status()));
  if (inject(WebSocketService).isDisconnected()) return true;
  return game.status() === null ? waitForFirstSync(game).then(decide) : decide();
};
