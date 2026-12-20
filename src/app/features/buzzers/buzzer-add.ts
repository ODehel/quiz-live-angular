import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';

// « Buzzers › Ajouter » (US-ANG-012) : le Wi-Fi de la box, tapé une fois, écrit dans chaque buzzer choisi par Bluetooth.
@Component({
    selector: 'app-buzzer-add',
    templateUrl: './buzzer-add.html',
    styleUrl: './buzzer-add.scss',
    imports: [Icon],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class BuzzerAdd {
    protected readonly accountOpen = signal(false);

    protected onAccountToggle(): void {
        this.accountOpen.update(open => !open);
    }
}
