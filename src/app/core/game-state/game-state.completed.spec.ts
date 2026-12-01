import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { gameCompleted } from './game-state.test-helpers';

describe('GameStateService, end of the game', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    describe('game_completed', () => {
        it('puts the game in COMPLETED, with no game_state_sync (CA-6, decision #136)', () => {
            receive(gameCompleted());

            expect(service.status()).toBe('COMPLETED');
        });
    });
});
