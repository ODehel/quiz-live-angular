import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PlayerAvatar } from '../../shared/domain/player-avatar/player-avatar';
import { Icon } from '../../shared/ui/icon/icon';

// Un participant dans sa place : connecté (son buzzer est connu), en attente, ou liste des buzzers inconnue (CA-10, CA-26).
export interface SlotPlayer {
    order: number;
    name: string;
    buzzer: string | undefined;
    state: 'connected' | 'waiting' | 'unknown';
}

// Une place de la grille du lobby (`.slot` de la maquette) : un participant, ou une place libre sans joueur (CA-12, CA-27). Elle ne lit rien.
@Component({
    selector: 'app-lobby-slot',
    imports: [Icon, PlayerAvatar],
    templateUrl: './lobby-slot.html',
    styleUrl: './lobby-slot.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        role: 'listitem',
        '[attr.data-testid]': "player() === null ? 'free-slot' : 'participant-slot'",
        '[attr.data-buzzer]': 'player()?.order',
        '[attr.data-state]': 'player()?.state',
        '[class.connected]': "player()?.state === 'connected'",
        '[class.waiting]': "player() !== null && player()?.state !== 'connected'",
        '[class.free]': 'player() === null',
    },
})
export class LobbySlot {
    readonly player = input<SlotPlayer | null>(null);
}
