import { Subject } from 'rxjs';
import { GameStateService } from './game-state.service';
import { questionMedia, questionOpen, questionTitle } from './game-state.test-helpers';

// Les médias déjà annoncés aux buzzers pour la question à venir (US-ANG-008 CA-87) : le hub confirme chaque annonce à l'admin par `question_media`.
describe('GameStateService, announced media', () => {
    let incoming: Subject<string>;
    let service: GameStateService;

    const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
    const announced = () => service.state().announcedMedia;

    beforeEach(() => {
        incoming = new Subject<string>();
        service = new GameStateService({ messages$: incoming, send: () => {} });
    });

    it('holds none before any announcement', () => {
        expect(announced()).toEqual([]);
    });

    it.each(['image', 'sound'])('holds the %s once the hub has announced it', media => {
        receive(questionMedia({ media }));

        expect(announced()).toEqual([media]);
    });

    it('holds the image and the sound of the same question', () => {
        receive(questionMedia({ media: 'image' }));
        receive(questionMedia({ media: 'sound' }));

        expect(announced()).toEqual(['image', 'sound']);
    });

    it('holds a media announced twice only once', () => {
        receive(questionMedia({ media: 'image' }));
        receive(questionMedia({ media: 'image' }));

        expect(announced()).toEqual(['image']);
    });

    it.each([
        ['an unknown media', { media: 'video' }],
        ['a media that is not a text', { media: 1 }],
        ['no media', { media: undefined }],
    ])('ignores a message with %s', (_name, changes) => {
        receive(questionMedia(changes));

        expect(announced()).toEqual([]);
    });

    it.each([
        ['an MCQ question', questionTitle()],
        ['a SPEED question', questionOpen()],
    ])('forgets them when %s begins: the next one has its own', (_name, begin) => {
        receive(questionMedia());

        receive(begin);

        expect(announced()).toEqual([]);
    });

    it('forgets them when another game is prepared', () => {
        receive(questionMedia());

        service.initFromGame({ id: 'game-2', quizId: 'quiz-1', participants: [] });

        expect(announced()).toEqual([]);
    });
});
