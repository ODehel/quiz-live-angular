import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';
import { BuzzerField } from '../../core/bluetooth/buzzer-bluetooth';
import { BuzzerFieldValues, invalidFields } from './buzzer-fields';

// Messages des champs hors bornes (US-ANG-012 CA-7).
const MESSAGES: Record<BuzzerField, string> = {
    wifiSsid: 'Le nom du Wi-Fi doit faire de 1 à 32 octets',
    wifiPassword: 'Le mot de passe du Wi-Fi doit faire de 8 à 63 octets',
    accountName: 'Le nom du compte doit faire de 1 à 64 octets',
    accountPassword: 'Le mot de passe du compte doit faire de 12 à 72 octets',
};

// « Buzzers › Ajouter » (US-ANG-012) : le Wi-Fi de la box, tapé une fois, écrit dans chaque buzzer choisi par Bluetooth.
@Component({
    selector: 'app-buzzer-add',
    templateUrl: './buzzer-add.html',
    styleUrl: './buzzer-add.scss',
    imports: [Icon],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class BuzzerAdd {
    protected readonly messages = MESSAGES;
    // Gardés en mémoire tant que la page est ouverte, jamais enregistrés (CA-5).
    protected readonly values = signal<BuzzerFieldValues>({ wifiSsid: '', wifiPassword: '', accountName: '', accountPassword: '' });
    protected readonly accountOpen = signal(false);
    // Les champs fautifs au dernier clic sur « Choisir un buzzer » ; `null` avant le premier (CA-8).
    protected readonly invalid = signal<BuzzerField[] | null>(null);

    protected onAccountToggle(): void {
        this.accountOpen.update(open => !open);
    }

    protected onInput(field: BuzzerField, event: Event): void {
        const value = (event.target as HTMLInputElement).value;
        this.values.update(values => ({ ...values, [field]: value }));
    }

    protected isInvalid(field: BuzzerField): boolean | null {
        const invalid = this.invalid();
        return invalid === null ? null : invalid.includes(field);
    }

    protected onChooseClick(): void {
        const invalid = invalidFields(this.values());
        this.invalid.set(invalid);
        if (invalid.includes('accountName') || invalid.includes('accountPassword')) this.accountOpen.set(true);
    }
}
