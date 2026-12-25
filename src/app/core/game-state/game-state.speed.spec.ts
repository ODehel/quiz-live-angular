import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { buzzLocked, buzzUnlocked, questionOpen, questionTitle, speedResultSummary, timerTick } from './game-state.test-helpers';

const without = (message: Record<string, unknown>, field: string) => Object.fromEntries(Object.entries(message).filter(([name]) => name !== field));

describe('GameStateService, SPEED question', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    describe('question_open', () => {
        it('opens the question straight away: status, index, type, title and time limit (CA-23)', () => {
            receive(questionOpen({ question_index: 3, title: 'Plus grand océan ?', time_limit: 25 }));

            expect(service.status()).toBe('QUESTION_OPEN');
            expect(service.state()).toMatchObject({
                questionIndex: 3,
                questionType: 'SPEED',
                questionTitle: 'Plus grand océan ?',
                timeLimit: 25,
            });
        });

        it('ignores the start date of the hub, whose clock is not the one of the master (decision #141)', () => {
            receive(questionOpen({ started_at: '2026-11-30T10:00:00.000Z' }));

            expect(service.state().startedAt).toBeNull();
        });

        it.each([
            ['question_open of an MCQ', questionOpen({ question_type: 'MCQ' })],
            ['question_open without a question type', without(questionOpen(), 'question_type')],
            ['question_open without a title', without(questionOpen(), 'title')],
            ['question_open whose index is not a number', questionOpen({ question_index: '0' })],
            ['question_open without a time limit', without(questionOpen(), 'time_limit')],
        ])('is ignored: %s', (_name, message) => {
            const before = service.state();

            receive(message);

            expect(service.state()).toEqual(before);
        });
    });

    describe('buzz_locked', () => {
        it('locks the question on the buzzer: status QUESTION_BUZZED and the participant who buzzed (CA-26)', () => {
            receive(questionOpen());

            receive(buzzLocked({ participant_order: 2, participant_name: 'Tom' }));

            expect(service.status()).toBe('QUESTION_BUZZED');
            expect(service.state()).toMatchObject({ currentBuzzer: { order: 2, name: 'Tom' } });
        });
    });

    describe('timer_tick', () => {
        it('is left aside once the hub has said that the time is over (decision #141)', () => {
            receive(questionOpen());
            receive({ type: 'timer_end' });
            const before = service.state();

            receive(timerTick({ remaining_seconds: 5 }));

            expect(service.state()).toEqual(before);
        });

        it('takes the time left of the hub while the question is open (CA-11, CA-23)', () => {
            receive(questionOpen());

            receive(timerTick({ remaining_seconds: 25 }));

            expect(service.state().remainingSeconds).toBe(25);
        });

        it('takes the latest tick over the time of a buzz_unlocked (CA-30)', () => {
            receive(questionOpen());
            receive(buzzLocked());
            receive(buzzUnlocked({ remaining_seconds: 14 }));

            receive(timerTick({ remaining_seconds: 9 }));

            expect(service.state().remainingSeconds).toBe(9);
        });

        it('is left aside while somebody holds the question: the time stays frozen (CA-56)', () => {
            receive(questionOpen());
            receive(buzzLocked());
            const before = service.state();

            receive(timerTick());

            expect(service.state()).toEqual(before);
        });

        it('is left aside once the question is closed (CA-56)', () => {
            receive(questionOpen());
            receive(speedResultSummary());
            const before = service.state();

            receive(timerTick());

            expect(service.state()).toEqual(before);
        });
    });

    describe('buzz_unlocked', () => {
        it('opens the question again: status QUESTION_OPEN, nobody holds it, and the time left is the one of the hub (CA-30)', () => {
            receive(questionOpen());
            receive(buzzLocked());

            receive(buzzUnlocked({ remaining_seconds: 14 }));

            expect(service.status()).toBe('QUESTION_OPEN');
            expect(service.state()).toMatchObject({ currentBuzzer: null, remainingSeconds: 14 });
        });

        it('remembers who was invalidated, in the order of the invalidations (CA-30)', () => {
            receive(questionOpen());
            receive(buzzLocked({ participant_order: 2, participant_name: 'Tom' }));
            receive(buzzUnlocked());
            receive(buzzLocked({ participant_order: 1, participant_name: 'Léa' }));

            receive(buzzUnlocked());

            expect(service.state()).toMatchObject({ invalidatedOrders: [2, 1] });
        });
    });

    describe('a new question', () => {
        it.each([
            ['SPEED', questionOpen({ question_index: 1 })],
            ['MCQ', questionTitle({ question_index: 1 })],
        ])('forgets the buzzer, the time left and the invalidated of the previous SPEED question: %s', (_type, next) => {
            receive(questionOpen());
            receive(buzzLocked({ participant_order: 1, participant_name: 'Léa' }));
            receive(buzzUnlocked());
            receive(buzzLocked({ participant_order: 2, participant_name: 'Tom' }));

            receive(next);

            expect(service.state()).toMatchObject({ currentBuzzer: null, remainingSeconds: null, invalidatedOrders: [] });
        });

        it.each([
            ['SPEED', questionOpen({ question_index: 1 })],
            ['MCQ', questionTitle({ question_index: 1 })],
        ])('forgets the winner of the previous SPEED question: %s', (_type, next) => {
            receive(questionOpen());
            receive(buzzLocked());
            receive(speedResultSummary());

            receive(next);

            expect(service.state()).toMatchObject({ lastSummarySpeed: null });
        });
    });

    describe('the messages of the buzz', () => {
        it.each([
            ['buzz_locked without a participant name', without(buzzLocked(), 'participant_name')],
            ['buzz_locked whose participant order is not a number', buzzLocked({ participant_order: '2' })],
            ['buzz_unlocked without the time left', without(buzzUnlocked(), 'remaining_seconds')],
            ['buzz_unlocked whose time left is not a number', buzzUnlocked({ remaining_seconds: '14' })],
        ])('are ignored when malformed: %s', (_name, message) => {
            receive(questionOpen());
            receive(buzzLocked({ participant_order: 1, participant_name: 'Léa' }));
            const before = service.state();

            receive(message);

            expect(service.state()).toEqual(before);
        });

        it('invalidates nobody when the question is released while nobody held it', () => {
            receive(questionOpen());

            receive(buzzUnlocked({ remaining_seconds: 9 }));

            expect(service.state()).toMatchObject({ status: 'QUESTION_OPEN', invalidatedOrders: [], remainingSeconds: 9 });
        });
    });

    describe('question_result_summary of a SPEED question', () => {
        it('closes the question and keeps the winner with the points earned and his order, which gives his buzzer (CA-32, CA-70)', () => {
            receive(questionOpen());
            receive(buzzLocked());

            receive(speedResultSummary());

            expect(service.status()).toBe('QUESTION_CLOSED');
            expect(service.state().lastSummarySpeed).toEqual({ winner: { participant_order: 2, participant_name: 'Tom', points_earned: 100 } });
        });

        it('keeps only what the screen reads of the winner, and does not refuse a summary whose other winner fields are missing or mistyped', () => {
            receive(questionOpen());
            receive(buzzLocked());

            receive(speedResultSummary({ winner: { participant_order: 2, participant_name: 'Tom', points_earned: 100, time_ms: 'fast' } }));

            expect(service.status()).toBe('QUESTION_CLOSED');
            expect(service.state().lastSummarySpeed).toEqual({ winner: { participant_order: 2, participant_name: 'Tom', points_earned: 100 } });
        });

        it('keeps no winner when nobody won, and closes all the same (CA-32)', () => {
            receive(questionOpen());

            receive(speedResultSummary({ winner: null }));

            expect(service.status()).toBe('QUESTION_CLOSED');
            expect(service.state().lastSummarySpeed).toEqual({ winner: null });
        });

        it('closes straight from QUESTION_BUZZED, when the invalidation ends the question without any buzz_unlocked (CA-30)', () => {
            receive(questionOpen());
            receive(buzzLocked());
            expect(service.status()).toBe('QUESTION_BUZZED');

            receive(speedResultSummary({ winner: null }));

            expect(service.status()).toBe('QUESTION_CLOSED');
        });

        it.each([
            ['a winner that is not an object', speedResultSummary({ winner: 'Tom' })],
            ['a winner without a participant name', speedResultSummary({ winner: { participant_order: 2, time_ms: 3200, points_earned: 100, cumulative_score: 220 } })],
            ['a winner without points', speedResultSummary({ winner: { participant_order: 2, participant_name: 'Tom', time_ms: 3200, cumulative_score: 220 } })],
            ['a winner without a participant order', speedResultSummary({ winner: { participant_name: 'Tom', time_ms: 3200, points_earned: 100, cumulative_score: 220 } })],
            ['a winner whose participant order is not a number', speedResultSummary({ winner: { participant_order: null, participant_name: 'Tom', time_ms: 3200, points_earned: 100, cumulative_score: 220 } })],
            ['no winner field at all', without(speedResultSummary(), 'winner')],
            ['a ranking that is not a list', speedResultSummary({ ranking: null })],
            ['a ranking entry without a score', speedResultSummary({ ranking: [{ rank: 1, participant_name: 'Tom', total_time_ms: 18200 }] })],
        ])('is ignored: a summary with %s', (_name, message) => {
            receive(questionOpen());
            receive(buzzLocked());
            const before = service.state();

            receive(message);

            expect(service.state()).toEqual(before);
        });

        it('updates the cumulative score of each participant from the ranking, matched by name, as the participant order is not in it (CA-33)', () => {
            service.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
            receive(questionOpen());
            receive(buzzLocked());

            receive(speedResultSummary());

            expect(service.state().participants).toMatchObject([
                { order: 1, name: 'Léa', cumulative_score: 10 },
                { order: 2, name: 'Tom', cumulative_score: 220 },
            ]);
        });

        it('keeps the rank of each participant from the ranking, matched by name, for the tile of the buzzer (CA-79)', () => {
            service.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
            receive(questionOpen());

            receive(speedResultSummary());

            expect(service.state().participants.map(({ rank }) => rank)).toEqual([2, 1]);
        });
    });
});
