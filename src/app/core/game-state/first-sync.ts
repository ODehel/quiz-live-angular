import { firstValueFrom, race, timer } from 'rxjs';
import { GameStateService, SYNC_TIMEOUT_MS } from './game-state.service';

// Attend le premier `game_state_sync` du hub, au plus SYNC_TIMEOUT_MS : écrit une fois pour les guards qui doivent connaître la partie après un rechargement (décisions #191, #195 et #346).
export const waitForFirstSync = (game: GameStateService): Promise<unknown> => firstValueFrom(race(game.firstSync$, timer(SYNC_TIMEOUT_MS)));

// Décide tout de suite quand une partie est en mémoire, sinon après le premier sync : la règle des guards du lobby, du pilotage et du contenu (décisions #346 et #356).
export const onceGameIsKnown = <T>(game: GameStateService, decide: () => T): T | Promise<T> =>
  game.status() === null ? waitForFirstSync(game).then(decide) : decide();
