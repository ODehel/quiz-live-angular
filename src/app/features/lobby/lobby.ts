import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';

@Component({
    selector: 'app-lobby',
    templateUrl: './lobby.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Lobby {
    private readonly gameState = inject(GameStateService);

    protected readonly participants = computed(() => this.gameState.state().participants);
}
