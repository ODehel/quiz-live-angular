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
});
