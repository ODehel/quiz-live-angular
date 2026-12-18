import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { gameAt, intermediateRanking, questionChoices, questionOpen, questionResultSummary, questionTitle, speedResultSummary } from './game-state.test-helpers';

const tom = { rank: 1, participant_name: 'Tom', participant_order: 2, buzzer_username: 'quiz_buzzer_02', cumulative_score: 220, total_time_ms: 18200 };
const without = (entry: Record<string, unknown>, field: string) => Object.fromEntries(Object.entries(entry).filter(([name]) => name !== field));

describe('GameStateService, intermediate ranking', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
        gameAt(service, receive, 'QUESTION_CLOSED');
    });

    // Le classement de droite (US-ANG-008 CA-83, CA-84) : le `ranking[]` du dernier `question_result_summary`, et la question après laquelle il vaut.
    describe('the standing', () => {
        const startGame = () => {
            service.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }] });
            service.applyStart({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }, { order: 2, buzzer_username: 'quiz_buzzer_02' }] });
        };

        it.each([
            ['an MCQ question', [questionTitle({ question_index: 2 }), questionChoices(), questionResultSummary()], questionResultSummary()['ranking']],
            ['a SPEED question', [questionOpen({ question_index: 2 }), speedResultSummary()], speedResultSummary()['ranking']],
        ])('keeps the ranking of the hub once %s is corrected, after the number of that question (CA-84)', (_name, messages, ranking) => {
            startGame();

            messages.forEach(receive);

            expect(service.state().standing).toEqual({ entries: ranking, afterQuestion: 3 });
        });

        // L'évolution est le gain de places d'un résumé au suivant, sur les rangs du hub (CA-84) : « = » au premier.
        it('gives no move at the first correction', () => {
            startGame();

            [questionTitle(), questionChoices(), questionResultSummary()].forEach(receive);

            expect(service.state().participants).toMatchObject([{ name: 'Léa', move: 0 }, { name: 'Tom', move: 0 }]);
        });

        it('gives each participant the places won since the previous correction: previous rank minus rank', () => {
            startGame();
            [questionTitle(), questionChoices(), questionResultSummary()].forEach(receive);

            [questionOpen({ question_index: 1 }), speedResultSummary({ ranking: [
                { rank: 1, participant_name: 'Léa', cumulative_score: 210, total_time_ms: 12000 },
                { rank: 2, participant_name: 'Tom', cumulative_score: 120, total_time_ms: 35000 },
            ] })].forEach(receive);

            expect(service.state().participants).toMatchObject([{ name: 'Léa', move: 1 }, { name: 'Tom', move: -1 }]);
        });
    });

    describe('intermediate_ranking', () => {
        it('keeps the standing of the correction until the hub sends one', () => {
            expect(service.state().standing?.entries).toEqual(questionResultSummary()['ranking']);
            expect(service.state().rankingBroadcasts).toBe(0);
        });

        it('replaces the standing with the ranking as it comes, every participant with its order, after the question played (CA-85, decision #312 D)', () => {
            receive(intermediateRanking());

            expect(service.state().standing).toEqual({ entries: intermediateRanking()['ranking'], afterQuestion: 1 });
        });

        it('counts each ranking the hub broadcasts, so that the standing flashes each time (CA-85)', () => {
            receive(intermediateRanking());
            receive(intermediateRanking());

            expect(service.state().rankingBroadcasts).toBe(2);
        });

        it('does not change the game nor the moves: same status, same participants, same question (CA-85, decision #312 D, US-014 CA-13)', () => {
            const before = service.state();

            receive(intermediateRanking());

            expect({ ...service.state(), ranking: null, standing: null, rankingBroadcasts: 0 }).toEqual({ ...before, ranking: null, standing: null, rankingBroadcasts: 0 });
        });

        it.each([
            ['without ranking', without(intermediateRanking(), 'ranking')],
            ['whose ranking is not a list', intermediateRanking({ ranking: 'Tom' })],
            ['whose ranking is null', intermediateRanking({ ranking: null })],
            ['with an entry without rank', intermediateRanking({ ranking: [without(tom, 'rank')] })],
            ['with an entry without name', intermediateRanking({ ranking: [without(tom, 'participant_name')] })],
            ['with an entry without score', intermediateRanking({ ranking: [without(tom, 'cumulative_score')] })],
            ['with an entry without total time', intermediateRanking({ ranking: [without(tom, 'total_time_ms')] })],
            ['with an entry whose score is not a number', intermediateRanking({ ranking: [{ ...tom, cumulative_score: '220' }] })],
            ['with a valid entry and a null one', intermediateRanking({ ranking: [tom, null] })],
            // L'ordre colore l'avatar (CA-70) : un ordre mal typé est refusé comme un score mal typé, jamais lu comme un buzzer.
            ['with an entry whose participant_order is not a number', intermediateRanking({ ranking: [{ ...tom, participant_order: '2' }] })],
        ])('is ignored, the master keeps what he sees: %s', (_name, message) => {
            const before = service.state();

            receive(message);

            expect(service.state()).toEqual(before);
        });

        it('accepts a ranking without participant_order nor buzzer_username: its avatars stay neutral (CA-70)', () => {
            receive(intermediateRanking({ ranking: [without(without(tom, 'participant_order'), 'buzzer_username')] }));

            expect(service.state().standing?.entries).toHaveLength(1);
        });

        it('accepts an empty ranking', () => {
            receive(intermediateRanking({ ranking: [] }));

            expect(service.state().standing?.entries).toEqual([]);
        });
    });

    describe('dismissRanking', () => {
        it('takes the ranking away: the overlay goes (CA-39)', () => {
            receive(intermediateRanking());

            service.dismissRanking();

            expect(service.state().ranking).toBeNull();
        });

        it('leaves the rest of the game as it is', () => {
            receive(intermediateRanking());
            const before = service.state();

            service.dismissRanking();

            expect(service.state()).toEqual({ ...before, ranking: null });
        });
    });

    describe('a new game', () => {
        it('forgets the ranking of the previous game when a game is created', () => {
            receive(intermediateRanking());

            service.initFromGame({ id: 'game-2', quizId: 'quiz-1', participants: [{ order: 1, name: 'Zoé' }] });

            expect(service.state().ranking).toBeNull();
        });

        it('forgets the standing of the previous game and its broadcasts when a game is created (CA-84)', () => {
            receive(intermediateRanking());

            service.initFromGame({ id: 'game-2', quizId: 'quiz-1', participants: [{ order: 1, name: 'Zoé' }] });

            expect(service.state().standing).toBeNull();
            expect(service.state().rankingBroadcasts).toBe(0);
        });
    });
});
