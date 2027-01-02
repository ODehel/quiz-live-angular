import { Subject } from 'rxjs';
import { GameStateService, GameStatus } from './game-state.service';
import { completedSync, fullSync, gameAt, gameCompleted } from './game-state.test-helpers';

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

        it.each(ACTIVE)('leaves the game of the lobby as it is when the sync says %s for another game (decisions #182 and #195)', status => {
            gameIsAt('PENDING');
            const before = service.state();

            receive(fullSync({ game_id: 'game-2', status, started_at: '2026-12-03T10:00:00.000Z', time_limit: 30 }));

            expect(service.state()).toBe(before);
        });

        it.each(ACTIVE)('starts the game of the lobby, with its buzzers and its scores, when the sync says %s for that game (US-ANG-007 CA-24, decision #351)', status => {
            const participants = [{ order: 1, name: 'Alice', cumulative_score: 80, buzzer_username: 'quiz_buzzer_01' }];
            gameIsAt('PENDING');

            receive(fullSync({ status, participants }));

            expect(service.state()).toMatchObject({ gameId: 'game-1', quizId: 'quiz-1', status, participants, resumedAt: 2 });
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

            receive(fullSync({ game_id: 'game-2', status, connected_buzzers: ['quiz_buzzer_03'] }));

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

    describe('a game that is being piloted and that the hub describes again after a reconnection (decision #338)', () => {
        const SCORES = [{ order: 1, name: 'Alice', cumulative_score: 80, buzzer_username: 'quiz_buzzer_01' }];

        it.each<[GameStatus, GameStatus]>([
            ['QUESTION_TITLE', 'QUESTION_OPEN'],
            ['QUESTION_OPEN', 'QUESTION_CLOSED'],
            ['QUESTION_CLOSED', 'QUESTION_TITLE'],
            ['QUESTION_OPEN', 'OPEN'],
        ])('puts the status of the hub in place of a late or early %s when the hub says %s', (local, hub) => {
            gameIsAt(local);

            receive(fullSync({ status: hub, question_index: 1, participants: SCORES }));

            expect(service.status()).toBe(hub);
        });

        it('takes the question index and the scores of the hub in a question', () => {
            gameIsAt('QUESTION_OPEN');

            receive(fullSync({ status: 'QUESTION_CLOSED', question_index: 0, participants: SCORES }));

            expect(service.state()).toMatchObject({ questionIndex: 0, participants: SCORES });
        });

        // Entre deux questions, le hub tient l'indice de la question à venir ; l'état tient la dernière jouée (décision #306 (a)), comme à une reprise.
        it.each([
            { k: 1, questionIndex: 0 },
            { k: 3, questionIndex: 2 },
        ])('keeps the last question played, $questionIndex, when the hub is OPEN at the next question $k', ({ k, questionIndex }) => {
            gameIsAt('QUESTION_CLOSED');

            receive(fullSync({ status: 'OPEN', question_index: k, participants: SCORES }));

            expect(service.state().questionIndex).toBe(questionIndex);
        });

        it('keeps what the question on screen is made of, the sync of the same question does not carry it', () => {
            gameIsAt('QUESTION_OPEN');
            const before = service.state();

            receive(fullSync({ status: 'QUESTION_CLOSED', question_index: 0, participants: SCORES }));

            expect(service.state()).toMatchObject({
                questionType: before.questionType,
                questionTitle: before.questionTitle,
                choices: before.choices,
                playerAnswers: before.playerAnswers,
                startedAt: before.startedAt,
                timeLimit: before.timeLimit,
            });
        });

        it('forgets that the next question was requested, the hub has answered since', () => {
            gameIsAt('QUESTION_CLOSED');

            receive(fullSync({ status: 'QUESTION_CLOSED', participants: SCORES }));

            expect(service.state().nextQuestionRequested).toBe(false);
        });

        it('changes nothing when the hub says what the master already sees', () => {
            gameIsAt('QUESTION_OPEN');
            const before = service.state();

            receive(fullSync({ status: 'QUESTION_OPEN', question_index: before.questionIndex, participants: before.participants }));

            expect(service.state()).toEqual(before);
        });

        it('ignores the sync of another game', () => {
            gameIsAt('QUESTION_OPEN');
            const before = service.state();

            receive(fullSync({ game_id: 'game-2', status: 'QUESTION_CLOSED', participants: SCORES }));

            expect(service.state()).toBe(before);
        });

        it('still replaces the connected buzzers', () => {
            gameIsAt('QUESTION_OPEN');

            receive(fullSync({ status: 'QUESTION_CLOSED', connected_buzzers: ['quiz_buzzer_03'] }));

            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_03']);
        });
    });

    describe('a COMPLETED game', () => {
        it('puts the status and the final ranking of the sync in the state, with the game fields of the sync (decision #191)', () => {
            receive(completedSync());

            expect(service.state()).toMatchObject({
                gameId: 'game-1',
                status: 'COMPLETED',
                quizId: 'quiz-1',
                finalRanking: gameCompleted()['ranking'],
            });
        });

        it('sets the status and the ranking in one single update, so that nobody sees COMPLETED without a ranking (decision #191)', () => {
            const update = vi.spyOn(service.state, 'update');

            receive(completedSync());

            expect(update).toHaveBeenCalledTimes(1);
            expect(service.state()).toMatchObject({ status: 'COMPLETED', finalRanking: gameCompleted()['ranking'] });
        });

        it('replaces the final ranking in memory instead of keeping it', () => {
            receive(completedSync());

            receive(completedSync({ ranking: [{ rank: 1, participant_name: 'Zoé', cumulative_score: 10, total_time_ms: 1000 }] }));

            expect(service.state().finalRanking).toEqual([{ rank: 1, participant_name: 'Zoé', cumulative_score: 10, total_time_ms: 1000 }]);
        });

        it('forgets that the next question was requested, so that a late INVALID_STATE does not bring the game back to QUESTION_CLOSED (decisions #175 and #191)', () => {
            gameIsAt('QUESTION_CLOSED');
            service.beginNextQuestion();

            receive(completedSync());
            receive({ type: 'error', code: 'INVALID_STATE' });

            expect(service.status()).toBe('COMPLETED');
            expect(service.state().nextQuestionRequested).toBe(false);
        });

        it('replaces the connected buzzers as well', () => {
            receive(completedSync({ connected_buzzers: ['quiz_buzzer_04'] }));

            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_04']);
            expect(service.buzzersKnown()).toBe(true);
        });

        it.each<[string, unknown]>([
            ['missing', undefined],
            ['null', null],
            ['a string', 'Tom'],
            ['an object', { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 }],
            ['a list of null', [null]],
            ['a list whose rank is a string', [{ rank: '1', participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 }]],
            ['a list whose participant_name is a number', [{ rank: 1, participant_name: 7, cumulative_score: 220, total_time_ms: 18200 }]],
            ['a list without total_time_ms', [{ rank: 1, participant_name: 'Tom', cumulative_score: 220 }]],
        ])('is rejected whole, buzzers included, when its ranking is %s (decisions #42 and #192)', (_case, ranking) => {
            receive({ type: 'buzzer_connected', username: 'quiz_buzzer_09' });
            const stateBefore = service.state();
            const buzzersBefore = service.connectedBuzzers();

            receive(completedSync({ ranking, connected_buzzers: ['quiz_buzzer_01'] }));

            expect(service.state()).toBe(stateBefore);
            expect(service.connectedBuzzers()).toBe(buzzersBefore);
        });

        it('accepts an empty ranking, a game that nobody played', () => {
            receive(completedSync({ ranking: [] }));

            expect(service.state()).toMatchObject({ status: 'COMPLETED', finalRanking: [] });
        });

        it('does not read the ranking of a sync that is not COMPLETED', () => {
            receive(fullSync({ ranking: 'Tom', connected_buzzers: ['quiz_buzzer_05'] }));

            expect(service.status()).toBe('PENDING');
            expect(service.state().finalRanking).toBeNull();
            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_05']);
        });
    });

    describe('remaining_seconds of a SPEED question (decision #191 point 3)', () => {
        it.each<[string, unknown]>([['a number', 14], ['a string', 'fourteen'], ['null', null]])('is neither validated nor stored when it is %s', (_case, remaining_seconds) => {
            receive(fullSync({ remaining_seconds }));

            expect(service.status()).toBe('PENDING');
            expect(service.state().remainingSeconds).toBeNull();
        });

        it('does not stop an active sync from replacing the connected buzzers when it is mistyped', () => {
            receive(fullSync({ status: 'QUESTION_BUZZED', remaining_seconds: 'fourteen', connected_buzzers: ['quiz_buzzer_06'] }));

            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_06']);
        });
    });

    describe('a COMPLETED game and the game in play (decision #195, which refines #192)', () => {
        const PILOTED: GameStatus[] = ['PENDING', 'OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'];

        it('leaves a game that is PENDING in memory as it is when the sync is the COMPLETED game of another game', () => {
            gameIsAt('PENDING');
            const before = service.state();

            receive(completedSync({ game_id: 'game-0' }));

            expect(service.state()).toBe(before);
            expect(service.isPiloting()).toBe(true);
        });

        // Une partie démarrée est décrite par le hub tant qu'il l'a (`adminGameState`) : décrire une autre partie, terminée, dit qu'elle n'existe plus (US-ANG-008 CA-94, #365).
        it.each(PILOTED.filter(status => status !== 'PENDING'))('forgets a game that is %s when the sync is the COMPLETED game of another game', status => {
            gameIsAt(status);

            receive(completedSync({ game_id: 'game-0' }));

            expect(service.state()).toMatchObject({ gameId: null, status: null });
        });

        it('still replaces the connected buzzers when it ignores the COMPLETED game of another game', () => {
            gameIsAt('PENDING');

            receive(completedSync({ game_id: 'game-0', connected_buzzers: ['quiz_buzzer_07'] }));

            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_07']);
        });

        it.each(PILOTED)('applies the COMPLETED game of the very game that is %s in memory, as a game_completed missed during a cut would have', status => {
            gameIsAt(status);

            receive(completedSync());

            expect(service.state()).toMatchObject({ gameId: 'game-1', status: 'COMPLETED', finalRanking: gameCompleted()['ranking'] });
            expect(service.isPiloting()).toBe(false);
        });

        it.each<GameStatus>(['COMPLETED', 'IN_ERROR'])('applies the COMPLETED game of another game when the game in memory is %s, since no game is piloted', status => {
            gameIsAt(status);

            receive(completedSync({ game_id: 'game-0' }));

            expect(service.state()).toMatchObject({ gameId: 'game-0', status: 'COMPLETED' });
        });

        it('applies the COMPLETED game when no game is in memory, as after a reload', () => {
            receive(completedSync({ game_id: 'game-0' }));

            expect(service.state()).toMatchObject({ gameId: 'game-0', status: 'COMPLETED' });
        });

        it('applies the COMPLETED game of another game after the master has given up the game in play', () => {
            gameIsAt('OPEN');
            service.reset();

            receive(completedSync({ game_id: 'game-0' }));

            expect(service.state()).toMatchObject({ gameId: 'game-0', status: 'COMPLETED' });
        });
    });

    describe('the first game_state_sync received (decision #195)', () => {
        const emissions = (): (() => number) => {
            let count = 0;
            service.firstSync$.subscribe(() => count++);
            return () => count;
        };

        it('has not come before any game_state_sync', () => {
            const count = emissions();

            receive({ type: 'buzzer_connected', username: 'quiz_buzzer_01' });
            receive({ type: 'auth_success' });

            expect(count()).toBe(0);
        });

        it.each<[string, string]>([
            ['a partial one', JSON.stringify({ type: 'game_state_sync', connected_buzzers: [] })],
            ['one with nothing in it', JSON.stringify({ type: 'game_state_sync' })],
            ['a full one', JSON.stringify(fullSync())],
            ['a rejected one', JSON.stringify(fullSync({ status: 'RUNNING' }))],
            ['an active one, which is ignored', JSON.stringify(fullSync({ status: 'OPEN' }))],
        ])('comes with %s', (_case, data) => {
            const count = emissions();

            incoming.next(data);

            expect(count()).toBe(1);
        });

        it('comes once, whatever the number of syncs that follow', () => {
            const count = emissions();

            receive(fullSync());
            receive({ type: 'game_state_sync', connected_buzzers: [] });

            expect(count()).toBe(1);
        });

        it('is told to a late subscriber, once', () => {
            receive({ type: 'game_state_sync', connected_buzzers: [] });
            receive({ type: 'game_state_sync', connected_buzzers: [] });

            const count = emissions();

            expect(count()).toBe(1);
        });

        it('is not forgotten when the game is reset: it is a fact of the connection, not of the game', () => {
            receive({ type: 'game_state_sync', connected_buzzers: [] });
            service.reset();

            const count = emissions();

            expect(count()).toBe(1);
        });
    });
});
