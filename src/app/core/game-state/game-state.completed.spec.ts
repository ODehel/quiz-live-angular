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

        it('keeps the final ranking of the hub as it comes: every participant, tied ranks included, no participant_order (CA-42, CA-44, decisions #136 and #144)', () => {
            receive(gameCompleted());

            expect(service.state()).toMatchObject({
                finalRanking: [
                    { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
                    { rank: 1, participant_name: 'Léa', cumulative_score: 220, total_time_ms: 18200 },
                    { rank: 3, participant_name: 'Max', cumulative_score: 90, total_time_ms: 25000 },
                ],
            });
        });
    });
});
