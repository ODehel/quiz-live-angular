import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { OutboundMessage } from '../websocket/websocket.service';
import { playerAnswered, questionChoices, questionTitle } from './game-state.test-helpers';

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
});
