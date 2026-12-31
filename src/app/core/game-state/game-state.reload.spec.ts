import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { fullSync } from './game-state.test-helpers';

// Un rechargement de la page (F5) repart d'un état vide : le sync complet que le hub envoie à l'authentification reprend la partie en cours (décision #346, qui rouvre #182 et #191).
describe('GameStateService, a game in progress found again after a reload (decision #346)', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
    const participants = [
        { order: 1, name: 'Léa', cumulative_score: 30, buzzer_username: 'quiz_buzzer_01' },
        { order: 2, name: 'Tom', cumulative_score: 0, buzzer_username: null },
    ];

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    describe('an OPEN game, between two questions', () => {
        it('is hydrated from the sync when nothing is in memory', () => {
            receive(fullSync({ status: 'OPEN', question_index: 2, participants, connected_buzzers: ['quiz_buzzer_01'] }));

            expect(service.state()).toMatchObject({ gameId: 'game-1', status: 'OPEN', quizId: 'quiz-1', participants });
            expect(service.isPiloting()).toBe(true);
            expect(service.connectedBuzzers()).toEqual(['quiz_buzzer_01']);
        });

        it.each([
            { k: 0, questionIndex: null, resumedAt: 0 },
            { k: 1, questionIndex: 0, resumedAt: 1 },
            { k: 4, questionIndex: 3, resumedAt: 4 },
        ])('keeps the last question played, $questionIndex, when the hub is at the next question $k (decision #306 (a))', ({ k, questionIndex, resumedAt }) => {
            receive(fullSync({ status: 'OPEN', question_index: k, participants }));

            expect(service.state()).toMatchObject({ questionIndex, resumedAt });
        });
    });
});
