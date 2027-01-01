import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { ConfirmationService } from '../confirmation/confirmation.service';
import { ConfirmOptions } from '../confirmation/confirm-dialog';
import { GameStateService } from '../game-state/game-state.service';
import { ToastService } from '../toast/toast.service';
import { GameCancellation } from './game-cancellation';
import { GameService } from './game.service';

const dialog: ConfirmOptions = { title: 'Abandonner ?', confirmLabel: 'Oui', cancelLabel: 'Non', variant: 'destructive' };

describe('GameCancellation, a confirmation left open while the hub announces the abandon (DEBTS « confirmation d\'abandon ouverte »)', () => {
    let abandoned$: Subject<void>;
    let answer: (confirmed: boolean) => void;
    let dismiss: ReturnType<typeof vi.fn>;
    let remove: ReturnType<typeof vi.fn>;
    let cancellation: GameCancellation;

    beforeEach(() => {
        abandoned$ = new Subject<void>();
        dismiss = vi.fn(() => answer(false));
        remove = vi.fn(() => Promise.resolve());
        TestBed.configureTestingModule({
            providers: [
                { provide: Router, useValue: { navigate: vi.fn() } },
                { provide: GameStateService, useValue: { abandoned$, reset: vi.fn() } },
                { provide: GameService, useValue: { delete: remove } },
                { provide: ToastService, useValue: { add: vi.fn(), error: vi.fn() } },
                {
                    provide: ConfirmationService,
                    useValue: { ask: () => new Promise<boolean>(resolve => (answer = resolve)), dismiss },
                },
            ],
        });
        cancellation = TestBed.inject(GameCancellation);
    });

    it('closes the confirmation when the hub announces the abandon, and deletes nothing', async () => {
        const run = cancellation.run('game-1', dialog);

        abandoned$.next();

        expect([await run, dismiss.mock.calls.length, remove.mock.calls.length]).toEqual([false, 1, 0]);
    });

    it('leaves the confirmation alone once it has been answered', async () => {
        const run = cancellation.run('game-1', dialog);
        answer(true);
        await run;

        abandoned$.next();

        expect(dismiss).not.toHaveBeenCalled();
    });
});
