import { Subject } from 'rxjs';
import { GameStateService, GameStatus } from './game-state.service';
import { fullSync, questionResultSummary, speedResultSummary } from './game-state.test-helpers';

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
});
