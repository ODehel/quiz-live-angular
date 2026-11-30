import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { OutboundMessage } from '../websocket/websocket.service';
import { questionTitle } from './game-state.test-helpers';

describe('GameStateService, MCQ question', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: (_message: OutboundMessage) => {} });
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
});
