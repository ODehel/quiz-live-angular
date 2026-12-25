import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { playerAnswered, questionChoices, questionResultSummary, questionTitle, timerTick } from './game-state.test-helpers';

describe('GameStateService, MCQ question', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    describe('question_title', () => {
        it('opens the title of the question: status, index, type, title and time limit', () => {
            receive(questionTitle({ question_index: 3, title: 'Capitale de la France ?', time_limit: 20 }));

            expect(service.status()).toBe('QUESTION_TITLE');
            expect(service.state()).toMatchObject({
                questionIndex: 3,
                questionType: 'MCQ',
                questionTitle: 'Capitale de la France ?',
                timeLimit: 20,
            });
        });
    });

    describe('question_title after another question', () => {
        it('forgets what the previous question left: choices, answers, the two flags and the correction', () => {
            receive(questionTitle());
            receive(questionChoices());
            receive(playerAnswered());
            receive({ type: 'all_answered' });
            receive({ type: 'timer_end' });
            receive(questionResultSummary());

            receive(questionTitle({ question_index: 1 }));

            expect(service.state()).toMatchObject({ choices: [], playerAnswers: [], allAnswered: false, timerEnded: false, lastSummaryMcq: null });
        });
    });

    describe('question_choices', () => {
        it('opens the question with its four choices', () => {
            receive(questionTitle());
            receive(questionChoices({ choices: ['Berlin', 'Paris', 'Rome', 'Madrid'] }));

            expect(service.status()).toBe('QUESTION_OPEN');
            expect(service.state()).toMatchObject({ choices: ['Berlin', 'Paris', 'Rome', 'Madrid'] });
        });

        it('ignores the start date of the hub, whose clock is not the one of the master (decision #141)', () => {
            receive(questionTitle());
            receive(questionChoices({ started_at: '2026-11-30T10:00:00.000Z' }));

            expect(service.state().startedAt).toBeNull();
        });
    });

    describe('player_answered', () => {
        it('keeps the answers received, in the order of arrival', () => {
            receive(playerAnswered({ participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 6100 }));
            receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200 }));

            expect(service.state()).toMatchObject({
                playerAnswers: [
                    { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 6100 },
                    { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200 },
                ],
            });
        });
    });

    describe('all_answered', () => {
        it('does not deduce it from the answers received, only from the message of the hub (decision #140)', () => {
            receive(playerAnswered({ participant_order: 1 }));
            receive(playerAnswered({ participant_order: 2 }));

            expect(service.state()).toMatchObject({ allAnswered: false });
        });

        it('flags that every player has answered', () => {
            receive({ type: 'all_answered' });

            expect(service.state()).toMatchObject({ allAnswered: true });
        });
    });

    describe('timer_end', () => {
        it('flags that the time is over', () => {
            expect(service.state()).toMatchObject({ timerEnded: false });

            receive({ type: 'timer_end' });

            expect(service.state()).toMatchObject({ timerEnded: true });
        });
    });

    describe('timer_tick', () => {
        it('is left aside once the hub has said that the time is over (decision #141)', () => {
            receive(questionTitle());
            receive(questionChoices());
            receive({ type: 'timer_end' });
            const before = service.state();

            receive(timerTick({ remaining_seconds: 5 }));

            expect(service.state()).toEqual(before);
        });

        it('takes the time left of the hub while the choices are shown (CA-11)', () => {
            receive(questionTitle());
            receive(questionChoices());

            receive(timerTick({ remaining_seconds: 25 }));

            expect(service.state().remainingSeconds).toBe(25);
        });

        it('is left aside before the choices are shown, whatever the hub says (CA-11)', () => {
            receive(questionTitle());
            const before = service.state();

            receive(timerTick());

            expect(service.state()).toEqual(before);
        });

        it('is left aside once the question is closed (CA-56)', () => {
            receive(questionTitle());
            receive(questionChoices());
            receive(questionResultSummary());
            const before = service.state();

            receive(timerTick());

            expect(service.state()).toEqual(before);
        });

        it.each([
            ['without the time left', { type: 'timer_tick' }],
            ['whose time left is not a number', timerTick({ remaining_seconds: '25' })],
        ])('is ignored when malformed: %s', (_name, message) => {
            receive(questionTitle());
            receive(questionChoices());
            const before = service.state();

            receive(message);

            expect(service.state()).toEqual(before);
        });

        it('is forgotten by the next question: its gauge starts from its own time limit', () => {
            receive(questionTitle());
            receive(questionChoices());
            receive(timerTick({ remaining_seconds: 5 }));

            receive(questionTitle({ question_index: 1 }));

            expect(service.state().remainingSeconds).toBeNull();
        });
    });

    describe('canCorrect', () => {
        const openQuestion = () => {
            receive(questionTitle());
            receive(questionChoices());
        };

        it('is false while the question is open and neither every player has answered nor the time is over', () => {
            openQuestion();
            receive(playerAnswered());

            expect(service.canCorrect()).toBe(false);
        });

        it.each([
            ['every player has answered', { type: 'all_answered' }],
            ['the time is over', { type: 'timer_end' }],
        ])('is true once %s', (_reason, message) => {
            openQuestion();

            receive(message);

            expect(service.canCorrect()).toBe(true);
        });

        it('is false before the choices are shown, even when the hub says that every player has answered', () => {
            receive(questionTitle());

            receive({ type: 'all_answered' });

            expect(service.canCorrect()).toBe(false);
        });
    });

    describe('question_result_summary', () => {
        const startGame = () =>
            service.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });

        it('closes the question and keeps the correct answer and the result of each participant', () => {
            receive(questionTitle());
            receive(questionChoices());

            receive(questionResultSummary());

            expect(service.status()).toBe('QUESTION_CLOSED');
            expect(service.state()).toMatchObject({
                lastSummaryMcq: {
                    correct_answer: 'C',
                    results: [
                        { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0 },
                        { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 5000, correct: true, points_earned: 100 },
                    ],
                },
            });
        });

        it('updates the cumulative score of each participant from the ranking, matched by name', () => {
            startGame();

            receive(questionResultSummary());

            expect(service.state().participants).toMatchObject([
                { order: 1, name: 'Léa', cumulative_score: 10 },
                { order: 2, name: 'Tom', cumulative_score: 120 },
            ]);
        });

        it('keeps the score of a participant the ranking does not list', () => {
            startGame();
            receive(questionResultSummary());

            receive(questionResultSummary({ ranking: [{ rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 15000 }] }));

            expect(service.state().participants).toMatchObject([
                { order: 1, name: 'Léa', cumulative_score: 10 },
                { order: 2, name: 'Tom', cumulative_score: 220 },
            ]);
        });
    });

    describe('the answers received over the answers expected (decision #140)', () => {
        const connect = (username: string) => receive({ type: 'buzzer_connected', username });
        // Les joueurs attendus, par leur ordre : M est leur nombre, que la scène MCQ compte (US-ANG-008 CA-13, CA-59).
        const expected = () => service.connectedParticipants().map(({ order }) => order);
        const startGame = () => {
            service.initFromGame({
                id: 'game-1',
                quizId: 'quiz-1',
                participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }, { order: 3, name: 'Zoé' }],
            });
            service.applyStart({
                participants: [
                    { order: 1, buzzer_username: 'quiz_buzzer_01' },
                    { order: 2, buzzer_username: 'quiz_buzzer_02' },
                    { order: 3, buzzer_username: null },
                ],
            });
        };

        it('expects an answer from each participant whose buzzer is assigned and connected, and from nobody else', () => {
            startGame();
            expect(expected()).toEqual([]);

            connect('quiz_buzzer_01');
            connect('quiz_buzzer_02');
            connect('quiz_buzzer_03');
            connect('admin');

            expect(expected()).toEqual([1, 2]);
        });

        it('follows the buzzers that disconnect and connect again', () => {
            startGame();
            connect('quiz_buzzer_01');
            connect('quiz_buzzer_02');

            receive({ type: 'buzzer_disconnected', username: 'quiz_buzzer_02' });
            expect(expected()).toEqual([1]);

            connect('quiz_buzzer_02');
            expect(expected()).toEqual([1, 2]);
        });

        it('counts the answers received', () => {
            expect(service.state().playerAnswers).toHaveLength(0);

            receive(playerAnswered({ participant_order: 1 }));
            receive(playerAnswered({ participant_order: 2 }));

            expect(service.state().playerAnswers.map(({ participant_order }) => participant_order)).toEqual([1, 2]);
        });
    });

    describe('beginNextQuestion, at the click on "Question suivante" (decision #135)', () => {
        const closeQuestion = () => {
            receive(questionTitle());
            receive(questionChoices());
            receive(questionResultSummary());
        };

        it('moves the game to OPEN without waiting for the hub, which sends nothing when it accepts', () => {
            closeQuestion();

            service.beginNextQuestion();

            expect(service.status()).toBe('OPEN');
        });

        it('goes back to QUESTION_CLOSED, with its correction, when the hub refuses with INVALID_STATE', () => {
            closeQuestion();
            service.beginNextQuestion();

            receive({ type: 'error', code: 'INVALID_STATE', message: 'This action is not allowed in the current game state.' });

            expect(service.status()).toBe('QUESTION_CLOSED');
            expect(service.state().lastSummaryMcq).not.toBeNull();
        });

        it('stays OPEN when the hub refuses for another reason', () => {
            closeQuestion();
            service.beginNextQuestion();

            receive({ type: 'error', code: 'ANSWERS_PENDING', message: 'Some players have not answered yet.' });

            expect(service.status()).toBe('OPEN');
        });

        it('does not go back to QUESTION_CLOSED when INVALID_STATE answers another command than the next question', () => {
            service.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }] });
            service.applyStart({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }] });

            receive({ type: 'error', code: 'INVALID_STATE', message: 'This action is not allowed in the current game state.' });

            expect(service.status()).toBe('OPEN');
        });

        it('does not go back to QUESTION_CLOSED once the hub has opened the next question, whatever it refuses later', () => {
            closeQuestion();
            service.beginNextQuestion();
            receive(questionTitle({ question_index: 1 }));
            receive(questionChoices({ question_index: 1 }));

            receive({ type: 'error', code: 'INVALID_STATE', message: 'This action is not allowed in the current game state.' });

            expect(service.status()).toBe('QUESTION_OPEN');
        });
    });

    describe('hubErrors$, every error the hub sends (decision #139)', () => {
        it('gives the code of each error, in the order of arrival', () => {
            const codes: string[] = [];
            service.hubErrors$.subscribe(code => codes.push(code));

            receive({ type: 'error', code: 'ANSWERS_PENDING', message: 'Some players have not answered yet.' });
            receive({ type: 'error', code: 'INVALID_STATE', message: 'This action is not allowed in the current game state.' });
            receive({ type: 'error', code: 'ANSWERS_PENDING', message: 'Some players have not answered yet.' });

            expect(codes).toEqual(['ANSWERS_PENDING', 'INVALID_STATE', 'ANSWERS_PENDING']);
        });

        it('gives it once the state is back to QUESTION_CLOSED', () => {
            receive(questionTitle());
            receive(questionChoices());
            receive(questionResultSummary());
            service.beginNextQuestion();
            let statusSeen: string | null = null;
            service.hubErrors$.subscribe(() => (statusSeen = service.status()));

            receive({ type: 'error', code: 'INVALID_STATE', message: 'This action is not allowed in the current game state.' });

            expect(statusSeen).toBe('QUESTION_CLOSED');
        });
    });

    describe('a message of the hub with a wrong field', () => {
        const without = (message: Record<string, unknown>, field: string) =>
            Object.fromEntries(Object.entries(message).filter(([name]) => name !== field));

        it.each([
            ['question_title without a title', without(questionTitle(), 'title')],
            ['question_title with a title that is not text', questionTitle({ title: 42 })],
            ['question_title with an index that is not a number', questionTitle({ question_index: '3' })],
            ['question_title without a time limit', without(questionTitle(), 'time_limit')],
            ['question_choices whose choices are not a list', questionChoices({ choices: 'A,B,C,D' })],
            ['question_choices whose choices are not all text', questionChoices({ choices: ['Berlin', 2, 'Rome', 'Madrid'] })],
            ['player_answered without a participant name', without(playerAnswered(), 'participant_name')],
            ['player_answered with an answer that is not text', playerAnswered({ answer: 2 })],
            ['player_answered with a time that is not a number', playerAnswered({ time_ms: '4200' })],
            ['error without a code', { type: 'error', message: 'Some players have not answered yet.' }],
            ['error with a code that is not text', { type: 'error', code: 7 }],
        ])('is ignored: %s', (_name, message) => {
            const before = service.state();
            const codes: string[] = [];
            service.hubErrors$.subscribe(code => codes.push(code));

            receive(message);

            expect(service.state()).toEqual(before);
            expect(codes).toEqual([]);
        });

        it.each([
            ['a summary whose results are not a list', questionResultSummary({ results: 'none' })],
            ['a summary with a result without a participant name', questionResultSummary({ results: [{ participant_order: 1, answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 10 }] })],
            ['a summary with a result whose answer is a number', questionResultSummary({ results: [{ participant_order: 1, participant_name: 'Léa', answer: 2, time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 10 }] })],
            ['a summary whose ranking is not a list', questionResultSummary({ ranking: null })],
            ['a summary with a ranking entry without a score', questionResultSummary({ ranking: [{ rank: 1, participant_name: 'Tom', total_time_ms: 15000 }] })],
            ['a summary whose correct answer is a number', questionResultSummary({ correct_answer: 3 })],
        ])('is ignored: %s', (_name, message) => {
            receive(questionTitle());
            receive(questionChoices());
            const before = service.state();

            receive(message);

            expect(service.state()).toEqual(before);
        });
    });
});
