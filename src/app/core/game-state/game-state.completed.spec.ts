import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { gameCompleted } from './game-state.test-helpers';

const tom = { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 };
const without = (entry: Record<string, unknown>, field: string) => Object.fromEntries(Object.entries(entry).filter(([name]) => name !== field));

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

        it('accepts an empty ranking: the game is over all the same', () => {
            receive(gameCompleted({ ranking: [] }));

            expect(service.status()).toBe('COMPLETED');
            expect(service.state().finalRanking).toEqual([]);
        });

        it('forgets the ranking of the previous game when a new game is created (CA-47)', () => {
            receive(gameCompleted());

            service.initFromGame({ id: 'game-2', quizId: 'quiz-1', participants: [{ order: 1, name: 'Zoé' }] });

            expect(service.status()).toBe('PENDING');
            expect(service.state()).toMatchObject({ finalRanking: null });
        });

        it('forgets the final ranking when the game state is reset', () => {
            receive(gameCompleted());

            service.reset();

            expect(service.state().finalRanking).toBeNull();
        });

        it('leaves no request for the next question pending: a late INVALID_STATE does not bring the finished game back to QUESTION_CLOSED (decision #135)', () => {
            service.beginNextQuestion();
            receive(gameCompleted());

            receive({ type: 'error', code: 'INVALID_STATE', message: 'late' });

            expect(service.status()).toBe('COMPLETED');
        });

        it.each([
            ['without ranking', without(gameCompleted(), 'ranking')],
            ['whose ranking is not a list', gameCompleted({ ranking: 'Tom' })],
            ['whose ranking is null', gameCompleted({ ranking: null })],
            ['with an entry without rank', gameCompleted({ ranking: [without(tom, 'rank')] })],
            ['with an entry without name', gameCompleted({ ranking: [without(tom, 'participant_name')] })],
            ['with an entry without score', gameCompleted({ ranking: [without(tom, 'cumulative_score')] })],
            ['with an entry without total time', gameCompleted({ ranking: [without(tom, 'total_time_ms')] })],
            ['with an entry whose rank is not a number', gameCompleted({ ranking: [{ ...tom, rank: '1' }] })],
            ['with an entry whose name is not a string', gameCompleted({ ranking: [{ ...tom, participant_name: 1 }] })],
            ['with a valid entry and a null one', gameCompleted({ ranking: [tom, null] })],
        ])('is ignored, the game goes on: %s', (_name, message) => {
            const before = service.state();

            receive(message);

            expect(service.state()).toEqual(before);
        });
    });
});
