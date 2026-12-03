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

        it.each(ACTIVE)('still replaces the connected buzzers and knows them after a reload when the sync says %s (CA-31, CA-33, decision #140)', status => {
            receive({ type: 'buzzer_connected', username: 'quiz_buzzer_09' });

            receive(fullSync({ status, connected_buzzers: ['quiz_buzzer_02', 'quiz_buzzer_01'] }));

            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_02', 'quiz_buzzer_01']);
            expect(service.buzzersKnown()).toBe(true);
        });

        it.each(ACTIVE)('replaces the connected buzzers without touching the game in memory when the sync says %s', status => {
            gameIsAt('PENDING');
            const before = service.state();

            receive(fullSync({ status, connected_buzzers: ['quiz_buzzer_03'] }));

            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_03']);
            expect(service.state()).toBe(before);
        });

        it.each<[string, unknown]>([
            ['participants', 'Alice'],
            ['question_index', '2'],
            ['quiz_id', 7],
            ['started_at', 1700000000],
            ['connected_buzzers', [{ username: 'quiz_buzzer_01' }]],
        ])('is rejected whole, buzzers included, when %s is %j (decision #42)', (field, value) => {
            receive({ type: 'buzzer_connected', username: 'quiz_buzzer_09' });
            const buzzersBefore = service.connectedBuzzers();

            receive(fullSync({ status: 'QUESTION_OPEN', connected_buzzers: ['quiz_buzzer_01'], [field]: value }));

            expect(service.connectedBuzzers()).toBe(buzzersBefore);
            expect(service.buzzersKnown()).toBe(false);
        });
    });
});
