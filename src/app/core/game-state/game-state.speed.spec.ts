import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { questionOpen } from './game-state.test-helpers';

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
    });
});
