import { Subject } from 'rxjs';
import { OutboundMessage } from '../websocket/websocket.service';
import { GameStateService, GameStatus } from './game-state.service';
import { fullSync, gameAt } from './game-state.test-helpers';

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

    // En `OPEN`, le hub tient l'indice de la prochaine question à déclencher (`moveToNextQuestion`) ; l'état local tient la dernière jouée, `null` avant la première.
    it.each([
        { k: 0, questionIndex: null, when: 'before the first question' },
        { k: 1, questionIndex: 0, when: 'after the first question' },
        { k: 4, questionIndex: 3, when: 'after the fourth question' },
    ])('keeps $questionIndex as the last question played when the hub is at the next question $k, $when (decision #306 (a))', async ({ k, questionIndex }) => {
        const resumed = service.resumeOpenGame('game-1');

        receive(openSync({ question_index: k }));
        await resumed;

        expect(service.state().questionIndex).toBe(questionIndex);
    });

    it('forgets what an earlier game left in memory: its question, its correction and its detail', async () => {
        gameAt(service, receive, 'QUESTION_CLOSED');
        const resumed = service.resumeOpenGame('game-2');

        receive(openSync({ game_id: 'game-2', question_index: 3 }));
        await resumed;

        expect(service.state()).toMatchObject({
            gameId: 'game-2',
            questionType: null,
            questionTitle: null,
            choices: [],
            timeLimit: null,
            lastSummaryMcq: null,
            questionDetails: [],
        });
    });

    // La reprise montre les scores du sync, sans rang, jusqu'à la prochaine correction ou au prochain classement (US-ANG-008 CA-84, décision #312 A).
    it('forgets the standing of an earlier game and its broadcasts: the resumed game has none yet', async () => {
        gameAt(service, receive, 'QUESTION_CLOSED');
        receive({ type: 'intermediate_ranking', ranking: [] });
        const resumed = service.resumeOpenGame('game-2');

        receive(openSync({ game_id: 'game-2', question_index: 3 }));
        await resumed;

        expect(service.state()).toMatchObject({ standing: null, rankingBroadcasts: 0 });
    });

    describe('the question the game was resumed at (US-ANG-008 CA-45)', () => {
        it('is not known for a game that was not resumed', () => {
            expect(service.state().resumedAt).toBeNull();
        });

        it.each([0, 2])('is the next question of the sync, %i, once the game is resumed', async k => {
            const resumed = service.resumeOpenGame('game-1');

            receive(openSync({ question_index: k }));
            await resumed;

            expect(service.state().resumedAt).toBe(k);
        });

        it('is forgotten when the game is reset, as after an abandon (decision #306)', async () => {
            const resumed = service.resumeOpenGame('game-1');
            receive(openSync({ question_index: 2 }));
            await resumed;

            service.reset();

            expect(service.state().resumedAt).toBeNull();
        });

        it('is forgotten when the master creates the next game, so that its results do not speak of a resume', async () => {
            const resumed = service.resumeOpenGame('game-1');
            receive(openSync({ question_index: 2 }));
            await resumed;

            service.initFromGame({ id: 'game-2', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }] });

            expect(service.state().resumedAt).toBeNull();
        });
    });

    describe('when the answer is not the open game', () => {
        it.each<GameStatus>(['PENDING', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED', 'COMPLETED', 'IN_ERROR'])(
            'resolves that it is not resumed when the sync says %s', async status => {
                const resumed = service.resumeOpenGame('game-1');

                receive(openSync({ status, ranking: [] }));

                await expect(resumed).resolves.toBe(false);
            });

        it.each<GameStatus>(['QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])(
            'hydrates nothing when the sync says %s: a game in a question is not resumed (decision #306 point 1)', async status => {
                const before = service.state();
                const resumed = service.resumeOpenGame('game-1');

                receive(openSync({ status }));
                await resumed;

                expect(service.state()).toBe(before);
                expect(service.isPiloting()).toBe(false);
            });

        // Rien en mémoire : le sync d'une autre partie active est celui d'un rechargement, la partie du hub est reprise (décision #346), mais pas celle de la ligne.
        it('resolves that it is not resumed when the open sync is of another game, which the reload rule takes as the game in progress (decision #346)', async () => {
            const resumed = service.resumeOpenGame('game-1');

            receive(openSync({ game_id: 'game-2' }));

            await expect(resumed).resolves.toBe(false);
            expect(service.state().gameId).toBe('game-2');
        });

        // Sans partie active, le hub répond par un sync sans champ de partie (`sendGameState(undefined)`) : la partie a disparu, rien n'est attendu de plus.
        it('resolves that it is not resumed when the answer carries no game, even if an open sync follows', async () => {
            const resumed = service.resumeOpenGame('game-1');

            receive({ type: 'game_state_sync', connected_buzzers: [] });
            receive(openSync());

            await expect(resumed).resolves.toBe(false);
        });

        it('resolves that it is not resumed and hydrates nothing when the open sync is mistyped (US-ANG-001 CA-20)', async () => {
            const before = service.state();
            const resumed = service.resumeOpenGame('game-1');

            receive(openSync({ question_index: '2' }));

            await expect(resumed).resolves.toBe(false);
            expect(service.state()).toBe(before);
        });
    });

    it('does not take an open sync received before the request for its answer', async () => {
        receive(openSync());
        const resumed = service.resumeOpenGame('game-1');

        receive(openSync({ game_id: 'game-2' }));

        await expect(resumed).resolves.toBe(false);
    });

    describe('when the hub does not answer', () => {
        beforeEach(() => vi.useFakeTimers());
        afterEach(() => vi.useRealTimers());

        const settled = (promise: Promise<boolean>) => {
            let result: boolean | 'pending' = 'pending';
            void promise.then(value => (result = value));
            return () => result;
        };

        it('still waits for the answer 1 ms before 10 seconds', async () => {
            const result = settled(service.resumeOpenGame('game-1'));

            await vi.advanceTimersByTimeAsync(9_999);

            expect(result()).toBe('pending');
        });

        it('resolves that it is not resumed after 10 seconds, the delay of decision #192, and hydrates nothing', async () => {
            const before = service.state();
            const result = settled(service.resumeOpenGame('game-1'));

            await vi.advanceTimersByTimeAsync(10_000);

            expect(result()).toBe(false);
            expect(service.state()).toBe(before);
        });

        it('does not resume with an open sync that comes after the 10 seconds, though the reload rule hydrates it (decision #346)', async () => {
            const result = settled(service.resumeOpenGame('game-1'));
            await vi.advanceTimersByTimeAsync(10_000);

            receive(openSync());
            await vi.advanceTimersByTimeAsync(0);

            expect(result()).toBe(false);
        });
    });
});
