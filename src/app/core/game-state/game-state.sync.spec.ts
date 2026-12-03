import { Subject } from 'rxjs';
import { GameStateService, GameStatus } from './game-state.service';
import { fullSync, gameAt } from './game-state.test-helpers';

describe('GameStateService, full game_state_sync (US-ANG-001 CA-20, decisions #191 and #195)', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
    const gameIsAt = (status: GameStatus) => gameAt(service, receive, status);

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    describe('a PENDING game', () => {
        it.each<GameStatus>(['OPEN', 'QUESTION_CLOSED'])('replaces the game in memory, even a game that is already %s', status => {
            gameIsAt(status);

            receive(fullSync({ game_id: 'game-2', quiz_id: 'quiz-2', question_index: 0, participants: [{ order: 1, name: 'Léa', cumulative_score: 0 }] }));

            expect(service.state()).toMatchObject({
                gameId: 'game-2',
                status: 'PENDING',
                questionIndex: 0,
                quizId: 'quiz-2',
                participants: [{ order: 1, name: 'Léa', cumulative_score: 0 }],
            });
        });
    });

    describe('a game that is active and not PENDING', () => {
        const ACTIVE: GameStatus[] = ['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'];

        it.each(ACTIVE)('leaves the game in memory as it is when the sync says %s, even for the same game (decisions #182 and #195)', status => {
            gameIsAt('PENDING');
            const before = service.state();

            receive(fullSync({ status, started_at: '2026-12-03T10:00:00.000Z', time_limit: 30, participants: [{ order: 1, name: 'Alice', cumulative_score: 80, buzzer_username: 'quiz_buzzer_01' }] }));

            expect(service.state()).toBe(before);
        });

        it.each(ACTIVE)('does not know any game after a reload when the sync says %s', status => {
            const before = service.state();

            receive(fullSync({ status }));

            expect(service.state()).toBe(before);
            expect(service.isPiloting()).toBe(false);
        });
    });
});
