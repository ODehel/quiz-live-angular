import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MAX_PARTICIPANTS } from '../../shared/domain/participant-name/participant-names';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { Icon } from '../../shared/ui/icon/icon';

// La carte « Buzzers » du dashboard (CA-12). Elle ne lit rien : `null` (liste inconnue ou « Déconnecté », CA-27, CA-31) la laisse vide,
// une liste connue et vide le dit en toutes lettres.
@Component({
    selector: 'app-buzzers-card',
    templateUrl: './buzzers-card.html',
    styleUrl: './buzzers-card.scss',
    imports: [Icon],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class BuzzersCard {
    readonly buzzers = input.required<readonly string[] | null>();
    // Un buzzer par participant : le hub sème dix comptes de buzzer, autant que de places.
    protected readonly capacity = MAX_PARTICIPANTS;
    protected readonly initialOf = initialOf;
}
