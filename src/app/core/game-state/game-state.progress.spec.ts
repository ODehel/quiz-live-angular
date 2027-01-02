import { Subject } from 'rxjs';
import { GameStateService, GameStatus } from './game-state.service';
import { buzzLocked, fullSync, playerAnswered, questionChoices, questionOpen, questionResultSummary, questionTitle, speedResultSummary, timerTick } from './game-state.test-helpers';

const PARTICIPANTS = [
    { order: 1, name: 'Léa', cumulative_score: 10, buzzer_username: 'quiz_buzzer_01' },
    { order: 2, name: 'Tom', cumulative_score: 120, buzzer_username: 'quiz_buzzer_02' },
];
const LEA = { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200 };
const TOM = { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 5000 };
const TOM_HOLDS = { buzzer_username: 'quiz_buzzer_02', participant_order: 2, participant_name: 'Tom' };

// Le `question_result_summary` d'un sync : les champs du message, sans son `type` (hub US-019 CA-57).
const withoutType = (message: Record<string, unknown>) => Object.fromEntries(Object.entries(message).filter(([name]) => name !== 'type'));

// Le sync de l'administrateur porte l'avancement de la question (hub US-019 CA-55 à CA-58, décision #350).
describe('GameStateService, the progress of the question carried by the sync (decision #350)', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
    const syncAt = (status: GameStatus, changes: Record<string, unknown> = {}) => receive(fullSync({ status, question_index: 0, participants: PARTICIPANTS, ...changes }));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    describe('after a reload', () => {
        it('finds the votes of an open MCQ again', () => {
            syncAt('QUESTION_OPEN', { player_answers: [LEA, TOM], all_answered: true });

            expect(service.state()).toMatchObject({ playerAnswers: [LEA, TOM], allAnswered: true });
            expect(service.canCorrect()).toBe(true);
        });

        it('waits for the missing votes of an open MCQ', () => {
            syncAt('QUESTION_OPEN', { remaining_seconds: 12, player_answers: [LEA], all_answered: false });

            expect(service.state()).toMatchObject({ playerAnswers: [LEA], allAnswered: false, remainingSeconds: 12 });
            expect(service.canCorrect()).toBe(false);
        });

        it('finds the buzzer that holds a SPEED question again, and those invalidated on it', () => {
            syncAt('QUESTION_BUZZED', { buzz_holder: TOM_HOLDS, invalidated_orders: [1] });

            expect(service.state()).toMatchObject({ currentBuzzer: { order: 2, name: 'Tom' }, invalidatedOrders: [1] });
        });

        it('has no buzzer on a SPEED question that nobody holds', () => {
            syncAt('QUESTION_OPEN', { buzz_holder: null, invalidated_orders: [2, 1] });

            expect(service.state()).toMatchObject({ currentBuzzer: null, invalidatedOrders: [2, 1] });
        });

        it('finds the correction of a closed MCQ again, with the ranking it gave', () => {
            const summary = questionResultSummary();

            syncAt('QUESTION_CLOSED', { question_result_summary: withoutType(summary) });

            expect(service.state()).toMatchObject({
                lastSummaryMcq: { correct_answer: 'C', results: summary['results'] },
                standing: { entries: summary['ranking'], afterQuestion: 1 },
                participants: [{ name: 'Léa', rank: 2, move: 0 }, { name: 'Tom', rank: 1, move: 0 }],
            });
        });

        it('finds the winner of a closed SPEED question again', () => {
            syncAt('QUESTION_CLOSED', { question_result_summary: withoutType(speedResultSummary()) });

            expect(service.state().lastSummarySpeed).toEqual({ winner: { participant_order: 2, participant_name: 'Tom', points_earned: 100 } });
        });

        it('adds the corrected question to the detail of the results once its title is read', () => {
            const summary = questionResultSummary();
            syncAt('QUESTION_CLOSED', { question_result_summary: withoutType(summary) });

            service.describeQuestion({ questionIndex: 0, type: 'MCQ', title: 'Une question', choices: ['A', 'B', 'C', 'D'], timeLimit: 20 });

            expect(service.state().questionDetails).toEqual([{ questionIndex: 0, title: 'Une question', type: 'MCQ', results: summary['results'] }]);
        });

        it('adds the closed SPEED question to the detail of the results as well', () => {
            syncAt('QUESTION_CLOSED', { question_result_summary: withoutType(speedResultSummary({ winner: null })) });

            service.describeQuestion({ questionIndex: 0, type: 'SPEED', title: 'Une question', choices: [], timeLimit: 20 });

            expect(service.state().questionDetails).toEqual([{ questionIndex: 0, title: 'Une question', type: 'SPEED', winner: null }]);
        });

        // Un champ mal typé n'invalide pas le sync (comme `remaining_seconds`, décision #191 point 3) : il est ignoré seul.
        it.each<[GameStatus, string, unknown]>([
            ['QUESTION_OPEN', 'player_answers', [{ ...LEA, answer: 7 }]],
            ['QUESTION_OPEN', 'player_answers', 'Léa'],
            ['QUESTION_OPEN', 'all_answered', 'yes'],
            ['QUESTION_BUZZED', 'buzz_holder', { participant_order: '2', participant_name: 'Tom' }],
            ['QUESTION_BUZZED', 'invalidated_orders', ['1']],
            ['QUESTION_CLOSED', 'question_result_summary', { correct_answer: 'C' }],
            ['QUESTION_CLOSED', 'question_result_summary', null],
        ])('resumes the game at %s without %s when it is %j', (status, field, value) => {
            syncAt(status, { [field]: value });

            expect(service.state()).toMatchObject({
                status, playerAnswers: [], allAnswered: false, currentBuzzer: null, invalidatedOrders: [], lastSummaryMcq: null, lastSummarySpeed: null, standing: null,
            });
        });
    });

    // Une coupure : l'écran garde la question, le sync de la reconnexion dit ce qu'il a manqué.
    describe('after a cut, on the question already on screen', () => {
        const piloting = (...messages: Record<string, unknown>[]) => {
            service.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
            service.applyStart({ participants: PARTICIPANTS });
            messages.forEach(receive);
        };

        it('replaces the votes by those of the hub, without counting twice the one already received', () => {
            piloting(questionTitle(), questionChoices(), playerAnswered(LEA));

            syncAt('QUESTION_OPEN', { player_answers: [LEA, TOM], all_answered: true });

            expect(service.state()).toMatchObject({ questionType: 'MCQ', playerAnswers: [LEA, TOM], allAnswered: true });
        });

        it('waits again when a player who has not voted came back during the cut', () => {
            piloting(questionTitle(), questionChoices(), playerAnswered(LEA), { type: 'all_answered' });

            syncAt('QUESTION_OPEN', { player_answers: [LEA], all_answered: false });

            expect(service.canCorrect()).toBe(false);
        });

        it('takes the buzzer that holds the question now', () => {
            piloting(questionOpen());

            syncAt('QUESTION_BUZZED', { buzz_holder: TOM_HOLDS, invalidated_orders: [1] });

            expect(service.state()).toMatchObject({ status: 'QUESTION_BUZZED', questionType: 'SPEED', currentBuzzer: { order: 2, name: 'Tom' }, invalidatedOrders: [1] });
        });

        it('forgets the buzzer that was invalidated meanwhile', () => {
            piloting(questionOpen(), buzzLocked());

            syncAt('QUESTION_OPEN', { buzz_holder: null, invalidated_orders: [2] });

            expect(service.state()).toMatchObject({ status: 'QUESTION_OPEN', currentBuzzer: null, invalidatedOrders: [2] });
        });

        it('starts again from the seconds that the hub says are left', () => {
            piloting(questionTitle(), questionChoices(), timerTick({ remaining_seconds: 25 }));

            syncAt('QUESTION_OPEN', { remaining_seconds: 9 });

            expect(service.state()).toMatchObject({ remainingSeconds: 9, timerEnded: false });
        });

        it('knows that the time ended meanwhile', () => {
            piloting(questionTitle(), questionChoices());

            syncAt('QUESTION_OPEN', { remaining_seconds: 0 });

            expect(service.state()).toMatchObject({ remainingSeconds: 0, timerEnded: true });
            expect(service.canCorrect()).toBe(true);
        });

        it('keeps the time it had when the sync gives none: the question is closed', () => {
            piloting(questionTitle(), questionChoices(), timerTick({ remaining_seconds: 25 }), { type: 'timer_end' });

            syncAt('QUESTION_CLOSED');

            expect(service.state()).toMatchObject({ remainingSeconds: 25, timerEnded: true });
        });

        it('catches the correction it missed: its result, its ranking, the places won and the detail of the question', () => {
            piloting(questionTitle(), questionChoices(), questionResultSummary({ ranking: [
                { rank: 1, participant_name: 'Léa', cumulative_score: 10, total_time_ms: 4200 },
                { rank: 2, participant_name: 'Tom', cumulative_score: 0, total_time_ms: 5000 },
            ] }));
            service.beginNextQuestion();
            [questionTitle({ question_index: 1, title: 'La suivante' }), questionChoices({ question_index: 1 })].forEach(receive);
            const summary = questionResultSummary();

            syncAt('QUESTION_CLOSED', { question_index: 1, question_result_summary: withoutType(summary) });

            expect(service.state()).toMatchObject({
                lastSummaryMcq: { correct_answer: 'C' },
                standing: { entries: summary['ranking'], afterQuestion: 2 },
                participants: [{ name: 'Léa', rank: 2, move: -1 }, { name: 'Tom', rank: 1, move: 1 }],
                questionDetails: [{ questionIndex: 0 }, { questionIndex: 1, title: 'La suivante' }],
            });
        });

        it('keeps the places won of a correction already received', () => {
            piloting(questionTitle(), questionChoices(), questionResultSummary());
            service.beginNextQuestion();
            const ranking = [
                { rank: 1, participant_name: 'Léa', cumulative_score: 200, total_time_ms: 9000 },
                { rank: 2, participant_name: 'Tom', cumulative_score: 120, total_time_ms: 15000 },
            ];
            const summary = questionResultSummary({ ranking });
            [questionTitle({ question_index: 1 }), questionChoices({ question_index: 1 }), summary].forEach(receive);

            syncAt('QUESTION_CLOSED', { question_index: 1, question_result_summary: withoutType(summary) });

            expect(service.state().participants).toMatchObject([{ name: 'Léa', rank: 1, move: 1 }, { name: 'Tom', rank: 2, move: -1 }]);
        });
    });

    // Le hub a avancé pendant la coupure : ce que l'écran montre n'est plus la question en jeu, `Play` relit la bonne comme après un rechargement.
    describe('after a cut, when the hub is at another question', () => {
        const MCQ = { questionIndex: 1, type: 'MCQ' as const, title: 'La suivante', choices: ['A', 'B', 'C', 'D'], timeLimit: 20 };
        beforeEach(() => {
            service.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
            service.applyStart({ participants: PARTICIPANTS });
        });

        it('forgets the previous question, its votes and its correction', () => {
            [questionTitle(), questionChoices(), playerAnswered(LEA), questionResultSummary()].forEach(receive);

            syncAt('QUESTION_OPEN', { question_index: 1, started_at: '2026-12-31T10:00:00.000Z', time_limit: 30, remaining_seconds: 21, player_answers: [TOM], all_answered: false });

            expect(service.state()).toMatchObject({
                questionIndex: 1, questionType: null, questionTitle: null, choices: [], playerAnswers: [TOM], lastSummaryMcq: null, timeLimit: 30, remainingSeconds: 21,
            });
        });

        it('keeps the detail of the questions played', () => {
            [questionTitle(), questionChoices(), questionResultSummary()].forEach(receive);

            syncAt('QUESTION_TITLE', { question_index: 1 });

            expect(service.state().questionDetails).toHaveLength(1);
        });

        it('shows the question read from the quiz, with the votes of the hub', () => {
            [questionTitle(), questionChoices(), questionResultSummary()].forEach(receive);
            syncAt('QUESTION_OPEN', { question_index: 1, player_answers: [TOM], all_answered: false });

            service.describeQuestion(MCQ);

            expect(service.state()).toMatchObject({ questionTitle: 'La suivante', choices: ['A', 'B', 'C', 'D'], playerAnswers: [TOM] });
        });

        it('reads an MCQ again when its choices were shown during the cut: the screen has only its title', () => {
            receive(questionTitle());

            syncAt('QUESTION_OPEN', { player_answers: [LEA], all_answered: false });

            expect(service.state()).toMatchObject({ questionIndex: 0, questionType: null, playerAnswers: [LEA] });
        });

        it('keeps an MCQ that still shows only its title', () => {
            receive(questionTitle());
            const before = service.state();

            syncAt('QUESTION_TITLE');

            expect(service.state()).toMatchObject({ questionType: 'MCQ', questionTitle: before.questionTitle });
        });
    });
});
