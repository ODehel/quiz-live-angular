import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { PlayerAvatar } from '../../shared/domain/player-avatar/player-avatar';
import { Icon } from '../../shared/ui/icon/icon';

// Un participant dans sa place : connecté (son buzzer est connu), en attente, ou liste des buzzers inconnue (CA-10, CA-26).
export interface SlotPlayer {
    order: number;
    name: string;
    buzzer: string | undefined;
    state: 'connected' | 'waiting' | 'unknown';
}

// Une place de la grille du lobby (`.slot` de la maquette) : un participant, ou une place libre sans joueur (CA-12, CA-27). Elle ne lit rien : le renommage est demandé au lobby.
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
    // Le crayon de la place (CA-34) : une place libre n'en a pas. Le lobby le désactive quand la partie démarre ou se supprime (CA-40).
    readonly renameDisabled = input(false);
    readonly rename = output<void>();
}
