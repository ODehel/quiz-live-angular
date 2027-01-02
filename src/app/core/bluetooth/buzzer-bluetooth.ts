import { Injectable, inject } from '@angular/core';
import { TIMER } from '../timer/timer';
import { BluetoothPeripheral, GattCharacteristic, WEB_BLUETOOTH } from './web-bluetooth';

// Contrat Bluetooth du buzzer : US-FW-024, recopié dans US-ANG-012 ; `hubFingerprint` : US-FW-025, US-ANG-013.
export const BUZZER_SERVICE = '17ace2bd-4c65-40e8-a56d-1dd6de2d238e';
export const IDENTITY = '32978cd4-0cb9-4943-a2ae-befb29ef4546';
export const CONFIGURATION = '7417d50b-571b-4fe2-bf14-79ebb731c87c';
export const RESULT = '197ff8e6-fb4e-408b-b87c-1b15e1fa4266';

// Les champs de `configuration`, dans l'ordre du contrat ; le compte est facultatif, ses deux champs ensemble.
export type BuzzerField = 'wifiSsid' | 'wifiPassword' | 'accountName' | 'accountPassword' | 'hubFingerprint' | 'character';

// Le modèle de personnage des réactions du buzzer (US-FW-014 CA-9, US-FW-024 constat 16) ; absent de `configuration`, le buzzer garde son réglage.
export type Character = 'male' | 'female';

export interface BuzzerConfiguration {
    wifiSsid: string;
    wifiPassword: string;
    accountName?: string;
    accountPassword?: string;
    hubFingerprint: string;
    character?: Character;
}

// `name` : le nom du périphérique, `null` si le navigateur ne le donne pas ; `account` : le compte du buzzer après l'échange,
// celui envoyé s'il est enregistré, sinon celui lu dans `identity` (`null` : aucun, un refus seulement).
export type BuzzerOutcome =
    | { kind: 'cancelled' }
    | { kind: 'missing-account' }
    | { kind: 'saved'; name: string | null; account: string }
    | { kind: 'refused'; name: string | null; account: string | null; fields: BuzzerField[] }
    | { kind: 'failed'; name: string | null };

// Délai maximal du choix d'un buzzer à la notification de `result` : connexion, lecture, écriture et réponse (US-ANG-012 CA-15).
const RESPONSE_DEADLINE_MS = 15_000;

const textOf = (value: DataView) => new TextDecoder().decode(value);

// La prochaine notification d'une caractéristique, en texte.
const nextNotification = (characteristic: GattCharacteristic) => new Promise<string>(resolve => {
    characteristic.addEventListener('characteristicvaluechanged', () => resolve(textOf(characteristic.value as DataView)), { once: true });
});

@Injectable({ providedIn: 'root' })
export class BuzzerBluetooth {
    private readonly bluetooth = inject(WEB_BLUETOOTH);
    private readonly timer = inject(TIMER);
    // Le navigateur peut parler aux buzzers (US-ANG-012 CA-17).
    readonly available = this.bluetooth !== null;

    // Choisir un buzzer dans la liste du navigateur puis lui écrire le Wi-Fi (US-ANG-012 CA-9 à CA-15).
    async configure(configuration: BuzzerConfiguration): Promise<BuzzerOutcome> {
        let device: BluetoothPeripheral;
        try {
            // Appelé seulement quand le Bluetooth existe (CA-17 : le bouton est désactivé sinon).
            device = await this.bluetooth!.requestDevice({ filters: [{ services: [BUZZER_SERVICE] }] });
        } catch (error) {
            return error instanceof DOMException && error.name === 'NotFoundError' ? { kind: 'cancelled' } : { kind: 'failed', name: null };
        }
        const name = device.name ?? null;
        try {
            return await this.withinDeadline(this.exchange(device, name, configuration));
        } catch {
            return { kind: 'failed', name };
        } finally {
            device.gatt.disconnect();
        }
    }

    private async exchange(device: BluetoothPeripheral, name: string | null, configuration: BuzzerConfiguration): Promise<BuzzerOutcome> {
        const server = await device.gatt.connect();
        const service = await server.getPrimaryService(BUZZER_SERVICE);
        const { account } = JSON.parse(textOf(await (await service.getCharacteristic(IDENTITY)).readValue())) as { account: string | null };
        // Le compte envoyé remplace celui du buzzer ; sans lui, le buzzer garde le sien (US-FW-024 CA-4, CA-6).
        const savedAccount = configuration.accountName ?? account;
        // Sans compte enregistré ni envoyé, le buzzer refuserait (US-FW-024 CA-5) : rien n'est écrit.
        if (savedAccount === null) return { kind: 'missing-account' };
        const result = await service.getCharacteristic(RESULT);
        // Abonné avant d'écrire : le buzzer notifie dès l'écriture reçue.
        const reply = nextNotification(result);
        await result.startNotifications();
        await (await service.getCharacteristic(CONFIGURATION)).writeValueWithResponse(new TextEncoder().encode(JSON.stringify(configuration)));
        const answer = JSON.parse(await reply) as { saved?: unknown; invalid?: BuzzerField[] };
        if (answer.saved === true) return { kind: 'saved', name, account: savedAccount };
        if (Array.isArray(answer.invalid)) return { kind: 'refused', name, account, fields: answer.invalid };
        throw new Error('unreadable result');
    }

    // L'échange l'emporte ou le délai tombe : dans les deux cas le délai est annulé, aucun minuteur ne survit.
    private async withinDeadline<T>(work: Promise<T>): Promise<T> {
        let cancel = () => {};
        const deadline = new Promise<never>((_, reject) => {
            cancel = this.timer.schedule(() => reject(new Error('no answer')), RESPONSE_DEADLINE_MS);
        });
        try {
            return await Promise.race([work, deadline]);
        } finally {
            cancel();
        }
    }
}
