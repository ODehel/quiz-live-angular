import { Subject } from 'rxjs';
import { GameStateService, GameStatus } from './game-state.service';
import { fullSync, gameAt } from './game-state.test-helpers';

const ACTIVE = ['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'] satisfies GameStatus[];

describe('GameStateService, a piloted game the hub no longer has after a cut (US-ANG-008 CA-94)', () => {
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

    it.each(ACTIVE)('forgets a game that was %s when the hub describes no game', status => {
        gameAt(service, receive, status);

        receive({ type: 'game_state_sync', connected_buzzers: [] });

        expect(service.state()).toMatchObject({ gameId: null, status: null });
    });

    it('tells once that the game is gone when the hub describes no game', () => {
        gameAt(service, receive, 'QUESTION_OPEN');

        receive({ type: 'game_state_sync', connected_buzzers: [] });

        expect(announced).toBe(1);
    });

    it.each(['COMPLETED', 'IN_ERROR'])('forgets the game when the hub only knows another game that is %s', status => {
        gameAt(service, receive, 'QUESTION_OPEN');

        receive(fullSync({ game_id: 'game-0', status, ranking: [] }));

        expect([service.status(), announced]).toEqual([null, 1]);
    });

    it('keeps the buzzers the hub lists with that sync', () => {
        gameAt(service, receive, 'OPEN');

        receive({ type: 'game_state_sync', connected_buzzers: ['quiz_buzzer_07'] });

        expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_07']);
    });

    it('keeps the game when the hub describes it again', () => {
        gameAt(service, receive, 'QUESTION_OPEN');

        receive(fullSync({ status: 'QUESTION_OPEN' }));

        expect([service.status(), announced]).toEqual(['QUESTION_OPEN', 0]);
    });

    it.each(['PENDING', 'COMPLETED', 'IN_ERROR'] satisfies GameStatus[])('leaves a game that is %s as it is', status => {
        gameAt(service, receive, status);

        receive({ type: 'game_state_sync', connected_buzzers: [] });

        expect([service.status(), announced]).toEqual([status, 0]);
    });

    it('says nothing when no game is piloted', () => {
        receive({ type: 'game_state_sync', connected_buzzers: [] });

        expect(announced).toBe(0);
    });
});
