import { Subject } from 'rxjs';
import { GameStateService, GameStatus } from './game-state.service';
import { fullSync, gameAt, questionTitle } from './game-state.test-helpers';

// Le sync d'une partie rechargée ne dit pas la question en cours : l'écran la relit du quiz et la pose (décision #346).
describe('GameStateService, the question of a game found again after a reload (decision #346)', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
    const reloadedAt = (status: GameStatus, changes: Record<string, unknown> = {}) => receive(fullSync({ status, question_index: 1, ...changes }));
    const MCQ = { questionIndex: 1, type: 'MCQ' as const, title: 'Quelle est la capitale de la France ?', choices: ['Berlin', 'Paris', 'Rome', 'Madrid'], timeLimit: 20 };
    const SPEED = { questionIndex: 1, type: 'SPEED' as const, title: 'Quel est le plus grand océan ?', choices: [], timeLimit: 20 };

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    it.each<GameStatus>(['QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_CLOSED'])('puts the type, the title and the time limit of an MCQ in the state when the game is %s', status => {
        reloadedAt(status);

        service.describeQuestion(MCQ);

        expect(service.state()).toMatchObject({ questionType: 'MCQ', questionTitle: MCQ.title, timeLimit: 20 });
    });

    it.each<GameStatus>(['QUESTION_OPEN', 'QUESTION_CLOSED'])('puts the choices of an MCQ in the state, shown to the buzzers already, when the game is %s', status => {
        reloadedAt(status);

        service.describeQuestion(MCQ);

        expect(service.state().choices).toEqual(['Berlin', 'Paris', 'Rome', 'Madrid']);
    });

    it('keeps the choices hidden while the MCQ shows only its title, question_choices brings them', () => {
        reloadedAt('QUESTION_TITLE');

        service.describeQuestion(MCQ);

        expect(service.state().choices).toEqual([]);
    });

    it.each<GameStatus>(['QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])('puts a SPEED question in the state, without choices, when the game is %s', status => {
        reloadedAt(status);

        service.describeQuestion(SPEED);

        expect(service.state()).toMatchObject({ questionType: 'SPEED', questionTitle: SPEED.title, choices: [] });
    });

    it('keeps the time limit that the hub gave, the question read may have changed since', () => {
        reloadedAt('QUESTION_OPEN', { started_at: '2026-12-31T10:00:00.000Z', time_limit: 30 });

        service.describeQuestion(MCQ);

        expect(service.state().timeLimit).toBe(30);
    });

    it('lets the chrono of the screen start from the time limit of the question when the hub gave none', () => {
        reloadedAt('QUESTION_TITLE');

        service.describeQuestion(MCQ);

        expect(service.state().timeLimit).toBe(20);
    });

    it('does not replace a question that the hub already announced since the reload', () => {
        reloadedAt('QUESTION_TITLE');
        receive(questionTitle({ question_index: 1, title: 'Annoncée par le hub' }));

        service.describeQuestion(MCQ);

        expect(service.state().questionTitle).toBe('Annoncée par le hub');
    });

    it('ignores a question that is not the one the game is at: the master has moved on while it was read', () => {
        reloadedAt('QUESTION_OPEN');

        service.describeQuestion({ ...MCQ, questionIndex: 0 });

        expect(service.state().questionType).toBeNull();
    });

    it.each<GameStatus>(['PENDING', 'OPEN', 'COMPLETED'])('ignores a question when the game is %s: none is in play', status => {
        gameAt(service, receive, status);
        const before = service.state();

        service.describeQuestion(MCQ);

        expect(service.state()).toBe(before);
    });
});
