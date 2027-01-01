import { Subject } from 'rxjs';
import { GameStateService, GameStatus } from './game-state.service';
import { fullSync } from './game-state.test-helpers';

// Un rechargement de la page (F5) repart d'un état vide : le sync complet que le hub envoie à l'authentification reprend la partie en cours (décision #346, qui rouvre #182 et #191).
describe('GameStateService, a game in progress found again after a reload (decision #346)', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
    // Dix secondes après le départ de la question ouverte des syncs ci-dessous.
    const NOW = Date.parse('2026-12-31T10:00:10.000Z');
    const STARTED_AT = '2026-12-31T10:00:00.000Z';
    const participants = [
        { order: 1, name: 'Léa', cumulative_score: 30, buzzer_username: 'quiz_buzzer_01' },
        { order: 2, name: 'Tom', cumulative_score: 0, buzzer_username: null },
    ];

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} }, () => NOW);
    });

    describe('an OPEN game, between two questions', () => {
        it('is hydrated from the sync when nothing is in memory', () => {
            receive(fullSync({ status: 'OPEN', question_index: 2, participants, connected_buzzers: ['quiz_buzzer_01'] }));

            expect(service.state()).toMatchObject({ gameId: 'game-1', status: 'OPEN', quizId: 'quiz-1', participants });
            expect(service.isPiloting()).toBe(true);
            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_01']);
        });

        it.each([
            { k: 0, questionIndex: null, resumedAt: 0 },
            { k: 1, questionIndex: 0, resumedAt: 1 },
            { k: 4, questionIndex: 3, resumedAt: 4 },
        ])('keeps the last question played, $questionIndex, when the hub is at the next question $k (decision #306 (a))', ({ k, questionIndex, resumedAt }) => {
            receive(fullSync({ status: 'OPEN', question_index: k, participants }));

            expect(service.state()).toMatchObject({ questionIndex, resumedAt });
        });
    });

    // L'authentification donne un premier sync, `auth_success` en demande un second : le second ne défait pas la reprise du premier.
    describe('a second sync of the same game, as the hub sends two after an authentication', () => {
        it('keeps an OPEN game at the question it was resumed at', () => {
            receive(fullSync({ status: 'OPEN', question_index: 2, participants }));
            const before = service.state();

            receive(fullSync({ status: 'OPEN', question_index: 2, participants }));

            expect(service.state()).toEqual(before);
        });

        it('keeps the question of a game in a question, once it is described', () => {
            receive(fullSync({ status: 'QUESTION_OPEN', question_index: 2, participants }));
            service.describeQuestion({ questionIndex: 2, type: 'MCQ', title: 'Une question', choices: ['A', 'B', 'C', 'D'], timeLimit: 20 });
            const before = service.state();

            receive(fullSync({ status: 'QUESTION_OPEN', question_index: 2, participants }));

            expect(service.state()).toEqual(before);
        });
    });

    describe('a game in the middle of a question', () => {
        const QUESTION_STATUSES: GameStatus[] = ['QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'];

        it.each(QUESTION_STATUSES)('is hydrated from the sync when it says %s, at the question the hub is at', status => {
            receive(fullSync({ status, question_index: 3, participants, connected_buzzers: ['quiz_buzzer_01'] }));

            expect(service.state()).toMatchObject({ gameId: 'game-1', status, questionIndex: 3, quizId: 'quiz-1', participants, resumedAt: 3 });
            expect(service.isPiloting()).toBe(true);
            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_01']);
        });

        it('does not know the question yet: the sync carries neither its type, nor its title, nor its choices', () => {
            receive(fullSync({ status: 'QUESTION_OPEN', question_index: 3, participants }));

            expect(service.state()).toMatchObject({ questionType: null, questionTitle: null, choices: [] });
        });

        it('takes when the question was opened and how long it lasts', () => {
            receive(fullSync({ status: 'QUESTION_OPEN', started_at: STARTED_AT, time_limit: 30, participants }));

            expect(service.state()).toMatchObject({ startedAt: STARTED_AT, timeLimit: 30 });
        });

        it('has 20 seconds left, from when it was opened, when nothing says it better (an MCQ)', () => {
            receive(fullSync({ status: 'QUESTION_OPEN', started_at: STARTED_AT, time_limit: 30, participants }));

            expect(service.state()).toMatchObject({ remainingSeconds: 20, timerEnded: false });
        });

        it('rounds the seconds left up, like the hub', () => {
            receive(fullSync({ status: 'QUESTION_OPEN', started_at: '2026-12-31T09:59:59.500Z', time_limit: 30, participants }));

            expect(service.state().remainingSeconds).toBe(20);
        });

        it('has no time left and its timer ended when the time is over', () => {
            receive(fullSync({ status: 'QUESTION_OPEN', started_at: '2026-12-31T09:58:00.000Z', time_limit: 30, participants }));

            expect(service.state()).toMatchObject({ remainingSeconds: 0, timerEnded: true });
        });

        it('takes the seconds left that the hub gives for a SPEED question, whatever the clock says', () => {
            receive(fullSync({ status: 'QUESTION_BUZZED', started_at: STARTED_AT, time_limit: 30, remaining_seconds: 14, participants }));

            expect(service.state().remainingSeconds).toBe(14);
        });

        it.each<[string, unknown]>([['a string', 'fourteen'], ['null', null]])('falls back on the clock when the seconds left are %s', (_case, remaining_seconds) => {
            receive(fullSync({ status: 'QUESTION_OPEN', started_at: STARTED_AT, time_limit: 30, remaining_seconds, participants }));

            expect(service.state().remainingSeconds).toBe(20);
        });

        it.each<GameStatus>(['QUESTION_TITLE', 'QUESTION_CLOSED'])('has no time left to count when the sync says %s: no question is open', status => {
            receive(fullSync({ status, participants }));

            expect(service.state()).toMatchObject({ startedAt: null, timeLimit: null, remainingSeconds: null, timerEnded: false });
        });
    });
});
