import { Subject } from 'rxjs';
import { GameStateService, GameStatus } from './game-state.service';
import {
    buzzLocked,
    buzzUnlocked,
    gameAt,
    gameCompleted,
    intermediateRanking,
    playerAnswered,
    questionChoices,
    questionMedia,
    questionOpen,
    questionResultSummary,
    questionTitle,
    speedResultSummary,
} from './game-state.test-helpers';

const internalError = { type: 'error', code: 'INTERNAL_ERROR', message: 'The game is in error: its state could not be saved.' };

describe('GameStateService, a game the hub put in error (US-ANG-010 CA-24, hub US-011 CA-36)', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    it.each(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'] satisfies GameStatus[])(
        'puts a game that was %s in IN_ERROR when the hub sends INTERNAL_ERROR, with no game_state_sync',
        status => {
            gameAt(service, receive, status);

            receive(internalError);

            expect(service.status()).toBe('IN_ERROR');
        },
    );

    it('is no longer piloting once in error: the menu and a new game are open again', () => {
        gameAt(service, receive, 'QUESTION_OPEN');

        receive(internalError);

        expect(service.isPiloting()).toBe(false);
    });

    it('leaves no request for the next question pending', () => {
        gameAt(service, receive, 'QUESTION_CLOSED');
        service.beginNextQuestion();

        receive(internalError);

        expect(service.state().nextQuestionRequested).toBe(false);
    });

    it.each(['PENDING', 'COMPLETED'] satisfies GameStatus[])('leaves a game that is %s as it is: nothing is being saved there', status => {
        gameAt(service, receive, status);

        receive(internalError);

        expect(service.status()).toBe(status);
    });

    it('still gives its code to hubErrors$, once the status is IN_ERROR', () => {
        gameAt(service, receive, 'QUESTION_OPEN');
        const seen: [string, GameStatus | null][] = [];
        service.hubErrors$.subscribe(code => seen.push([code, service.status()]));

        receive(internalError);

        expect(seen).toEqual([['INTERNAL_ERROR', 'IN_ERROR']]);
    });

    // Un message que le hub a émis avant l'erreur peut arriver après elle : IN_ERROR est terminal (US-ANG-010, « IN_ERROR — irréversible »).
    describe.each([
        ['question_title', questionTitle()],
        ['question_open', questionOpen()],
        ['buzz_locked', buzzLocked()],
        ['buzz_unlocked', buzzUnlocked()],
        ['question_choices', questionChoices()],
        ['player_answered', playerAnswered()],
        ['all_answered', { type: 'all_answered' }],
        ['timer_end', { type: 'timer_end' }],
        ['question_result_summary (MCQ)', questionResultSummary()],
        ['question_result_summary (SPEED)', speedResultSummary()],
        ['game_completed', gameCompleted()],
        ['intermediate_ranking', intermediateRanking()],
        ['question_media', questionMedia()],
    ] satisfies [string, Record<string, unknown>][])('a late %s', (_name, late) => {
        it('leaves the status and the whole state as the error left them', () => {
            gameAt(service, receive, 'QUESTION_OPEN');
            receive(internalError);
            const inError = service.state();

            receive(late);

            expect(service.state()).toEqual(inError);
        });
    });

    it('opens the next game normally once the state is reset', () => {
        gameAt(service, receive, 'QUESTION_OPEN');
        receive(internalError);
        service.reset();
        service.initFromGame({ id: 'game-2', quizId: 'quiz-2', participants: [{ order: 1, name: 'Alice' }] });

        receive(questionTitle());

        expect(service.status()).toBe('QUESTION_TITLE');
    });
});
