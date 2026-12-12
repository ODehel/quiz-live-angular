import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { questionResultSummary, questionTitle } from './game-state.test-helpers';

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
});
