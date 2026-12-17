import { Subject } from 'rxjs';
import { OutboundMessage } from '../websocket/websocket.service';
import { GameStateService } from './game-state.service';
import { fullSync } from './game-state.test-helpers';

describe('GameStateService, resuming an open game (US-ANG-006 CA-6, decision #306)', () => {
    let incoming: Subject<string>;
    let sent: OutboundMessage[];
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
    const openSync = (changes: Record<string, unknown> = {}) => fullSync({
        status: 'OPEN',
        question_index: 0,
        participants: [
            { order: 1, name: 'Léa', cumulative_score: 30, buzzer_username: 'quiz_buzzer_01' },
            { order: 2, name: 'Tom', cumulative_score: 0, buzzer_username: null },
        ],
        connected_buzzers: ['quiz_buzzer_01'],
        ...changes,
    });

    beforeEach(() => {
        incoming = new Subject<string>();
        sent = [];
        service = new GameStateService({ messages$: incoming, send: message => sent.push(message) });
    });

    it('asks the hub for the state of the game', () => {
        void service.resumeOpenGame('game-1');

        expect(sent).toEqual([{ type: 'request_game_state' }]);
    });

    it('hydrates the game of the open sync that answers, and resolves that it is resumed', async () => {
        const resumed = service.resumeOpenGame('game-1');

        receive(openSync());

        await expect(resumed).resolves.toBe(true);
        expect(service.state()).toMatchObject({
            gameId: 'game-1',
            status: 'OPEN',
            quizId: 'quiz-1',
            participants: [
                { order: 1, name: 'Léa', cumulative_score: 30, buzzer_username: 'quiz_buzzer_01' },
                { order: 2, name: 'Tom', cumulative_score: 0, buzzer_username: null },
            ],
        });
        expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_01']);
        expect(service.isPiloting()).toBe(true);
    });
});
