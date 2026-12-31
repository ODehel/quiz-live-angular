import { firstValueFrom, race, timer } from 'rxjs';
import { GameStateService, SYNC_TIMEOUT_MS } from './game-state.service';

// Attend le premier `game_state_sync` du hub, au plus SYNC_TIMEOUT_MS : écrit une fois pour les guards qui doivent connaître la partie après un rechargement (décisions #191, #195 et #346).
export const waitForFirstSync = (game: GameStateService): Promise<unknown> => firstValueFrom(race(game.firstSync$, timer(SYNC_TIMEOUT_MS)));
