import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';
import { BuzzerBluetooth, Character } from '../../core/bluetooth/buzzer-bluetooth';
import { HubCertificate } from '../../core/hub/hub-certificate';
import { BuzzerFieldValues, configurationOf, invalidFields, outOfBoundsMessage, TypedField } from './buzzer-fields';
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
    private readonly hubCertificate = inject(HubCertificate);
    // Le message d'un champ hors de ses bornes (CA-7).
    protected readonly messageOf = outOfBoundsMessage;
    // Sans Web Bluetooth ou hors contexte sécurisé, le bouton est désactivé et un message l'explique (CA-17).
    protected readonly available = this.bluetooth.available;
    // Gardés en mémoire tant que la page est ouverte, jamais enregistrés (CA-5).
    protected readonly values = signal<BuzzerFieldValues>({ wifiSsid: '', wifiPassword: '', accountName: '', accountPassword: '' });
    protected readonly accountOpen = signal(false);
    // Le personnage choisi pour les buzzers de la visite ; `null` : « Inchangé », rien n'est envoyé (CA-19).
    protected readonly character = signal<Character | null>(null);
    protected readonly characterChoices: { testId: string; label: string; value: Character | null }[] = [
        { testId: 'character-unchanged', label: 'Inchangé', value: null },
        { testId: 'character-male', label: 'Masculin', value: 'male' },
        { testId: 'character-female', label: 'Féminin', value: 'female' },
    ];
    // Les champs fautifs au dernier clic sur « Choisir un buzzer » ; `null` avant le premier (CA-8).
    protected readonly invalid = signal<TypedField[] | null>(null);
    // Un buzzer choisi est en cours de traitement : le bouton est désactivé (CA-9).
    protected readonly busy = signal(false);
    // Le dernier buzzer choisi n'avait pas de compte, et le volet était vide (CA-12).
    protected readonly missingAccount = signal(false);
    // Les buzzers configurés pendant la visite, dans l'ordre des choix (CA-16).
    protected readonly configured = signal<ConfiguredBuzzer[]>([]);

    // L'empreinte du certificat du hub, écrite à chaque buzzer et gardée en mémoire ; `null` tant qu'elle n'est pas lue (US-ANG-013 CA-1, CA-8).
    protected readonly hubFingerprint = signal<string | null>(null);
    // Le hub n'a pas donné son empreinte : aucun buzzer ne peut être configuré avant de recharger la page (US-ANG-013 CA-4).
    protected readonly fingerprintUnreadable = signal(false);

    constructor() {
        // Lue à l'ouverture et non au clic : `requestDevice` doit rester dans le geste de l'utilisateur (US-ANG-013 CA-3).
        void this.readFingerprint();
    }

    // Replier le volet vide le compte : ce qui n'est plus à l'écran n'est pas écrit au buzzer suivant (CA-6).
    protected onAccountToggle(): void {
        this.values.update(values => ({ ...values, accountName: '', accountPassword: '' }));
        this.accountOpen.update(open => !open);
    }

    protected onInput(field: TypedField, event: Event): void {
        const value = (event.target as HTMLInputElement).value;
        this.values.update(values => ({ ...values, [field]: value }));
    }

    protected isInvalid(field: TypedField): boolean | null {
        const invalid = this.invalid();
        return invalid === null ? null : invalid.includes(field);
    }

    protected async onChooseClick(): Promise<void> {
        const invalid = invalidFields(this.values());
        this.invalid.set(invalid);
        this.missingAccount.set(false);
        const hubFingerprint = this.hubFingerprint();
        if (invalid.length > 0 || hubFingerprint === null) return;
        this.busy.set(true);
        const outcome = await this.bluetooth.configure(configurationOf(this.values(), hubFingerprint, this.character()));
        this.busy.set(false);
        if (outcome.kind === 'cancelled') return;
        if (outcome.kind === 'missing-account') {
            this.accountOpen.set(true);
            this.missingAccount.set(true);
            return;
        }
        this.configured.update(configured => [...configured, configuredBuzzerOf(outcome)]);
    }

    private async readFingerprint(): Promise<void> {
        try {
            this.hubFingerprint.set(await this.hubCertificate.readFingerprint());
        } catch {
            this.fingerprintUnreadable.set(true);
        }
    }
}
