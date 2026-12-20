import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';
import { BuzzerBluetooth, BuzzerField } from '../../core/bluetooth/buzzer-bluetooth';
import { BuzzerFieldValues, configurationOf, invalidFields, outOfBoundsMessage } from './buzzer-fields';
import { ConfiguredBuzzer, configuredBuzzerOf } from './configured-buzzer';

// « Buzzers › Ajouter » (US-ANG-012) : le Wi-Fi de la box, tapé une fois, écrit dans chaque buzzer choisi par Bluetooth.
@Component({
    selector: 'app-buzzer-add',
    templateUrl: './buzzer-add.html',
    styleUrl: './buzzer-add.scss',
    imports: [Icon],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class BuzzerAdd {
    private readonly bluetooth = inject(BuzzerBluetooth);
    // Le message d'un champ hors de ses bornes (CA-7).
    protected readonly messageOf = outOfBoundsMessage;
    // Sans Web Bluetooth ou hors contexte sécurisé, le bouton est désactivé et un message l'explique (CA-17).
    protected readonly available = this.bluetooth.available;
    // Gardés en mémoire tant que la page est ouverte, jamais enregistrés (CA-5).
    protected readonly values = signal<BuzzerFieldValues>({ wifiSsid: '', wifiPassword: '', accountName: '', accountPassword: '' });
    protected readonly accountOpen = signal(false);
    // Les champs fautifs au dernier clic sur « Choisir un buzzer » ; `null` avant le premier (CA-8).
    protected readonly invalid = signal<BuzzerField[] | null>(null);
    // Un buzzer choisi est en cours de traitement : le bouton est désactivé (CA-9).
    protected readonly busy = signal(false);
    // Le dernier buzzer choisi n'avait pas de compte, et le volet était vide (CA-12).
    protected readonly missingAccount = signal(false);
    // Les buzzers configurés pendant la visite, dans l'ordre des choix (CA-16).
    protected readonly configured = signal<ConfiguredBuzzer[]>([]);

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

    protected async onChooseClick(): Promise<void> {
        const invalid = invalidFields(this.values());
        this.invalid.set(invalid);
        this.missingAccount.set(false);
        if (invalid.includes('accountName') || invalid.includes('accountPassword')) this.accountOpen.set(true);
        if (invalid.length > 0) return;
        this.busy.set(true);
        const outcome = await this.bluetooth.configure(configurationOf(this.values()));
        this.busy.set(false);
        if (outcome.kind === 'cancelled') return;
        if (outcome.kind === 'missing-account') {
            this.accountOpen.set(true);
            this.missingAccount.set(true);
            return;
        }
        this.configured.update(configured => [...configured, configuredBuzzerOf(outcome)]);
    }
}
