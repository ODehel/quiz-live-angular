import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { fullSync, questionOpen, questionResultSummary, questionTitle, speedResultSummary } from './game-state.test-helpers';

describe('GameStateService, per-question detail of the results', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    describe('MCQ summary', () => {
        it('keeps an entry with the question index and title of the state, its type and the results of the message (CA-45, decision #256)', () => {
            receive(questionTitle({ question_index: 3, title: 'Capitale ?' }));

            receive(questionResultSummary());

            expect(service.state().questionDetails).toEqual([
                { questionIndex: 3, title: 'Capitale ?', type: 'MCQ', results: questionResultSummary()['results'] },
            ]);
        });
    });

    describe('SPEED summary', () => {
        it('keeps an entry with the winner of the message, without the buzzers (CA-45, decision #256)', () => {
            receive(questionOpen({ question_index: 1, title: 'Océan ?' }));

            receive(speedResultSummary());

            expect(service.state().questionDetails).toEqual([
                { questionIndex: 1, title: 'Océan ?', type: 'SPEED', winner: { participant_order: 2, participant_name: 'Tom', points_earned: 100 } },
            ]);
        });

        it('keeps a null winner when nobody won (CA-46)', () => {
            receive(questionOpen());

            receive(speedResultSummary({ winner: null }));

            expect(service.state().questionDetails).toEqual([
                { questionIndex: 0, title: 'Quel est le plus grand océan ?', type: 'SPEED', winner: null },
            ]);
        });
    });

    describe('accumulation', () => {
        it('keeps the entries of the questions played, a new question not erasing the previous ones (CA-45)', () => {
            receive(questionTitle({ question_index: 0, title: 'Q zéro' }));
            receive(questionResultSummary());
            receive(questionOpen({ question_index: 1, title: 'Q un' }));
            receive(speedResultSummary());

            expect(service.state().questionDetails.map(({ questionIndex, title, type }) => ({ questionIndex, title, type }))).toEqual([
                { questionIndex: 0, title: 'Q zéro', type: 'MCQ' },
                { questionIndex: 1, title: 'Q un', type: 'SPEED' },
            ]);
        });

        it('sorts the entries by question index, whatever the order of arrival (CA-45)', () => {
            receive(questionTitle({ question_index: 2, title: 'Q deux' }));
            receive(questionResultSummary());
            receive(questionTitle({ question_index: 0, title: 'Q zéro' }));
            receive(questionResultSummary());

            expect(service.state().questionDetails.map(({ questionIndex }) => questionIndex)).toEqual([0, 2]);
        });

        it('replaces the entry of a question by the last summary received for it (decision #256, Q6)', () => {
            receive(questionTitle({ question_index: 0, title: 'Avant' }));
            receive(questionResultSummary());
            receive(questionTitle({ question_index: 0, title: 'Après' }));
            receive(questionResultSummary({ results: [] }));

            expect(service.state().questionDetails).toEqual([{ questionIndex: 0, title: 'Après', type: 'MCQ', results: [] }]);
        });
    });

    describe('summary without a question in the state', () => {
        it.each([
            ['question index', 'questionIndex'],
            ['title', 'questionTitle'],
        ])('adds no entry when the %s of the state is null, the rest of the summary being applied as usual', (_, field) => {
            service.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 2, name: 'Tom' }] });
            receive(questionTitle());
            service.state.update(state => ({ ...state, [field]: null }));

            receive(questionResultSummary());

            expect(service.state().questionDetails).toEqual([]);
            expect(service.status()).toBe('QUESTION_CLOSED');
            expect(service.state().lastSummaryMcq).not.toBeNull();
            expect(service.state().participants).toEqual([{ order: 2, name: 'Tom', cumulative_score: 120, rank: 1, move: 0 }]);
        });
    });

    describe('life of the detail', () => {
        beforeEach(() => {
            receive(questionTitle());
            receive(questionResultSummary());
        });

        it('forgets the detail when a new game is created (decision #256, j)', () => {
            service.initFromGame({ id: 'game-2', quizId: 'quiz-1', participants: [{ order: 1, name: 'Zoé' }] });

            expect(service.state().questionDetails).toEqual([]);
        });

        it('forgets the detail when the game state is reset', () => {
            service.reset();

            expect(service.state().questionDetails).toEqual([]);
        });

        it('keeps the detail when a game_state_sync arrives', () => {
            receive(fullSync({ game_id: 'game-2' }));

            expect(service.state().questionDetails).toHaveLength(1);
        });

        it('keeps the detail when the next question opens', () => {
            receive(questionOpen({ question_index: 1 }));

            expect(service.state().questionDetails).toHaveLength(1);
        });
    });
});
