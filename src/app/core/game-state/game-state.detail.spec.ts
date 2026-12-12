import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { questionOpen, questionResultSummary, questionTitle, speedResultSummary } from './game-state.test-helpers';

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
                { questionIndex: 1, title: 'Océan ?', type: 'SPEED', winner: { participant_name: 'Tom', points_earned: 100 } },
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
});
