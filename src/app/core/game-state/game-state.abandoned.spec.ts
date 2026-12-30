import { Subject } from 'rxjs';
import { GameStateService, GameStatus } from './game-state.service';
import { gameAt } from './game-state.test-helpers';

const abandoned = (gameId?: unknown) => ({ type: 'game_abandoned', game_id: gameId });

describe('GameStateService, a game the hub reports as abandoned (US-ANG-008 CA-91, hub US-010 CA-70)', () => {
    let incoming: Subject<string>;
    let service: GameStateService;
    let announced: number;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
        announced = 0;
        service.abandoned$.subscribe(() => announced++);
    });

    it.each(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'] satisfies GameStatus[])(
        'forgets the game that was %s when the hub says it is abandoned',
        status => {
            gameAt(service, receive, status);

            receive(abandoned('game-1'));

            expect(service.state()).toMatchObject({ gameId: null, status: null, participants: [] });
        },
    );

    it('tells once that the game is abandoned', () => {
        gameAt(service, receive, 'QUESTION_OPEN');

        receive(abandoned('game-1'));

        expect(announced).toBe(1);
    });

    it('leaves the game as it is when the abandoned game is another one', () => {
        gameAt(service, receive, 'QUESTION_OPEN');

        receive(abandoned('game-2'));

        expect([service.status(), announced]).toEqual(['QUESTION_OPEN', 0]);
    });

    it.each([undefined, 42, null])('ignores a message whose game_id is %s', gameId => {
        gameAt(service, receive, 'QUESTION_OPEN');

        receive(abandoned(gameId));

        expect([service.status(), announced]).toEqual(['QUESTION_OPEN', 0]);
    });

    it.each(['PENDING', 'COMPLETED', 'IN_ERROR'] satisfies GameStatus[])('leaves a game that is %s as it is: the hub announces none', status => {
        gameAt(service, receive, status);

        receive(abandoned('game-1'));

        expect([service.status(), announced]).toEqual([status, 0]);
    });

    it('says nothing when no game is piloted', () => {
        receive(abandoned('game-1'));

        expect(announced).toBe(0);
    });

    it('says nothing a second time when the hub repeats the message', () => {
        gameAt(service, receive, 'QUESTION_OPEN');

        receive(abandoned('game-1'));
        receive(abandoned('game-1'));

        expect(announced).toBe(1);
    });
});
