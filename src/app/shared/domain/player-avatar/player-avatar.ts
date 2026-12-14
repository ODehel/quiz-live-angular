import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { initialOf } from "./initial";

@Component({
    selector: 'app-player-avatar',
    templateUrl: 'player-avatar.html',
    host: { '[attr.data-buzzer]': 'buzzerNumber()' },
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlayerAvatar {
    readonly playerName = input.required<string>();
    // L'ordre du participant (1 à 10, US-010 CA-8 du hub) : `data-buzzer` lui donne la couleur de son buzzer (US-ANG-008 CA-70).
    readonly buzzerNumber = input.required<number>();
    readonly firstLetter = computed(() => initialOf(this.playerName()));
}