import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { GameStateService } from '../game-state/game-state.service';
import { ToastService } from '../toast/toast.service';
import { GameService } from './game.service';
import { GameView, isViewable } from './game-view';

@Component({ template: '' })
class BlankPage {}

// « Voir » d'une partie ouverte (US-ANG-006 CA-6, US-ANG-002 CA-15, décision #306) ; la partie en attente (CA-5, CA-16) est prouvée par les specs des deux écrans.
describe('GameView, an open game', () => {
    let resumeOpenGame: ReturnType<typeof vi.fn<(gameId: string) => Promise<boolean>>>;
    let getById: ReturnType<typeof vi.fn>;
    let active: ReturnType<typeof signal<boolean>>;
    let inMemory: ReturnType<typeof signal<{ gameId: string | null }>>;

    beforeEach(() => {
        resumeOpenGame = vi.fn<(gameId: string) => Promise<boolean>>();
        getById = vi.fn();
        active = signal(false);
        inMemory = signal({ gameId: null });
        TestBed.configureTestingModule({
            providers: [
                { provide: GameService, useValue: { getById } },
                { provide: GameStateService, useValue: { resumeOpenGame, isActive: active.asReadonly(), state: inMemory.asReadonly() } },
                provideRouter([{ path: 'pilot/play', component: BlankPage }]),
            ],
        });
    });

    const open = (id = 'game-1') => TestBed.inject(GameView).open(id, 'OPEN');
    const url = () => TestBed.inject(Router).url;

    it('resumes the game from the hub, then opens the pilot screen, without reading it by REST', async () => {
        resumeOpenGame.mockResolvedValue(true);

        await open('game-1');

        expect(resumeOpenGame).toHaveBeenCalledExactlyOnceWith('game-1');
        expect(getById).not.toHaveBeenCalled();
        expect(url()).toBe('/pilot/play');
    });

    it('warns with "La partie n\'a pas pu être ouverte" and stays where it is when the game cannot be resumed (decision #306 point 3)', async () => {
        resumeOpenGame.mockResolvedValue(false);

        await open('game-1');

        expect(TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration })))
            .toEqual([{ message: 'La partie n\'a pas pu être ouverte', type: 'error', duration: 4000 }]);
        expect(url()).toBe('/');
    });

    describe('when a game is already started in memory', () => {
        it('opens the pilot screen of the same game without asking the hub, so that the richer local state is kept (decision #306 point 4)', async () => {
            active.set(true);
            inMemory.set({ gameId: 'game-1' });

            await open('game-1');

            expect(resumeOpenGame).not.toHaveBeenCalled();
            expect(url()).toBe('/pilot/play');
        });

        it('asks the hub all the same when the game in memory is the same one, still pending: the answer to its start was lost (decision #306 (c))', async () => {
            inMemory.set({ gameId: 'game-1' });
            resumeOpenGame.mockResolvedValue(true);

            await open('game-1');

            expect(resumeOpenGame).toHaveBeenCalledExactlyOnceWith('game-1');
        });

        it('asks the hub when the game started in memory is another one', async () => {
            active.set(true);
            inMemory.set({ gameId: 'game-2' });
            resumeOpenGame.mockResolvedValue(true);

            await open('game-1');

            expect(resumeOpenGame).toHaveBeenCalledExactlyOnceWith('game-1');
            expect(url()).toBe('/pilot/play');
        });
    });
});

// « Voir » d'une partie terminée (US-ANG-006 CA-4, réécrit) : les résultats se relisent du hub, jamais d'une mémoire qui n'existe plus après un rechargement.
describe('GameView, a completed game', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                { provide: GameService, useValue: {} },
                { provide: GameStateService, useValue: {} },
                provideRouter([{ path: 'games/:id/results', component: BlankPage }]),
            ],
        });
    });

    it('opens the results of the game, whose id is in the address, without touching the state of the pilot', async () => {
        await TestBed.inject(GameView).open('game-1', 'COMPLETED');

        expect(TestBed.inject(Router).url).toBe('/games/game-1/results');
    });
});

// « Voir » d'une partie en erreur (US-ANG-006 CA-4, rouvert par la décision #297 du hub) : les résultats partiels se relisent du hub, comme ceux d'une partie terminée.
describe('GameView, a game in error', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                { provide: GameService, useValue: {} },
                { provide: GameStateService, useValue: {} },
                provideRouter([{ path: 'games/:id/results', component: BlankPage }]),
            ],
        });
    });

    it('opens the partial results of the game, whose id is in the address, without touching the state of the pilot', async () => {
        await TestBed.inject(GameView).open('game-1', 'IN_ERROR');

        expect(TestBed.inject(Router).url).toBe('/games/game-1/results');
    });
});

describe('isViewable', () => {
    it.each([
        ['PENDING', true],
        ['OPEN', true],
        ['COMPLETED', true],
        ['QUESTION_OPEN', false],
        ['QUESTION_CLOSED', false],
        ['IN_ERROR', true],
    ] as const)('%s is viewable: %s, a game in a question having only « Supprimer »', (status, viewable) => {
        expect(isViewable(status)).toBe(viewable);
    });
});
