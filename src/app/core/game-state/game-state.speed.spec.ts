import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { buzzLocked, buzzUnlocked, questionOpen, questionTitle, speedResultSummary } from './game-state.test-helpers';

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
        it('closes the question and keeps the winner with the points earned (CA-32)', () => {
            receive(questionOpen());
            receive(buzzLocked());

            receive(speedResultSummary());

            expect(service.status()).toBe('QUESTION_CLOSED');
            expect(service.state()).toMatchObject({
                lastSummarySpeed: { winner: { participant_order: 2, participant_name: 'Tom', time_ms: 3200, points_earned: 100, cumulative_score: 220 } },
            });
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
    });
});
