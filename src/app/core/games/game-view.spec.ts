import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { GameStateService } from '../game-state/game-state.service';
import { ToastService } from '../toast/toast.service';
import { GameService } from './game.service';
import { GameView } from './game-view';

@Component({ template: '' })
class BlankPage {}

// « Voir » d'une partie ouverte (US-ANG-006 CA-6, US-ANG-002 CA-15, décision #306) ; la partie en attente (CA-5, CA-16) est prouvée par les specs des deux écrans.
describe('GameView, an open game', () => {
    let resumeOpenGame: ReturnType<typeof vi.fn<(gameId: string) => Promise<boolean>>>;
    let getById: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        resumeOpenGame = vi.fn<(gameId: string) => Promise<boolean>>();
        getById = vi.fn();
        TestBed.configureTestingModule({
            providers: [
                { provide: GameService, useValue: { getById } },
                { provide: GameStateService, useValue: { resumeOpenGame } },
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
});
