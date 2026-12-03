import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom, race, timer } from 'rxjs';
import { GameStateService } from './game-state.service';

// Délai d'attente du premier sync, comme `POST /token` (`auth.service.ts`, décision #192).
const FIRST_SYNC_TIMEOUT_MS = 10_000;

// Ouvre l'écran des résultats finaux seulement pour une partie terminée ; sinon retour au dashboard (comportement non spécifié par le CDC, décision #173).
// Un rechargement de la page repart d'un état vide : le guard attend le premier `game_state_sync`, qui peut porter la partie terminée (décisions #191 et #195).
export const completedGameGuard: CanActivateFn = async () => {
  const game = inject(GameStateService);
  const router = inject(Router);
  if (game.status() !== 'COMPLETED') await firstValueFrom(race(game.firstSync$, timer(FIRST_SYNC_TIMEOUT_MS)));
  return game.status() === 'COMPLETED' || router.parseUrl('/dashboard');
};
