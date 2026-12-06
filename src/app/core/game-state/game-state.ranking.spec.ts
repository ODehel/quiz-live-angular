import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { gameAt, intermediateRanking } from './game-state.test-helpers';

describe('GameStateService, intermediate ranking', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
        gameAt(service, receive, 'QUESTION_CLOSED');
    });

    describe('intermediate_ranking', () => {
        it('has no ranking before the hub sends one', () => {
            expect(service.state().ranking).toBeNull();
        });

        it('keeps the ranking as it comes, every participant (CA-37, CA-38)', () => {
            receive(intermediateRanking());

            expect(service.state().ranking).toMatchObject([
                { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
                { rank: 2, participant_name: 'Léa', cumulative_score: 90, total_time_ms: 25000 },
                { rank: 3, participant_name: 'Max', cumulative_score: 0, total_time_ms: 0 },
            ]);
        });

        it('does not change the game: same status, same participants, same question (CA-37, US-014 CA-13)', () => {
            const before = service.state();

            receive(intermediateRanking());

            expect({ ...service.state(), ranking: null }).toEqual({ ...before, ranking: null });
        });

        it('replaces the ranking already shown when the master asks again', () => {
            receive(intermediateRanking());

            receive(intermediateRanking({ ranking: [{ rank: 1, participant_name: 'Léa', cumulative_score: 300, total_time_ms: 9000 }] }));

            expect(service.state().ranking).toHaveLength(1);
        });
    });
});
