import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { GameStateService } from './core/game-state/game-state.service';
import { GameService } from './core/games/game.service';
import { ThemeService } from './core/themes/theme.service';
import { stubIconIn } from './shared/ui/icon/icon.test-helpers';
import { ParticipantNameDialog } from './features/lobby/participant-name-dialog';
import { ThemeNameDialog } from './features/themes/theme-name-dialog';

describe('The two name dialogs, side by side', () => {
  it('do not collide on the same component id (NG0912)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [
        { provide: DialogRef, useValue: { close: vi.fn() } },
        { provide: DIALOG_DATA, useValue: { id: 'theme-1', order: 1, name: 'Tom' } },
        { provide: ThemeService, useValue: {} },
        { provide: GameService, useValue: {} },
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: new Subject<string>(), send: () => {} }) },
      ],
    });

    stubIconIn(ThemeNameDialog);
    stubIconIn(ParticipantNameDialog);
    await TestBed.createComponent(ThemeNameDialog).whenStable();
    await TestBed.createComponent(ParticipantNameDialog).whenStable();

    expect(warn.mock.calls.filter(([message]) => String(message).includes('NG0912'))).toEqual([]);
    warn.mockRestore();
  });
});
