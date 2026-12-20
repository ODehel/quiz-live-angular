import { Injectable, inject } from '@angular/core';
import { BluetoothPeripheral, GattCharacteristic, WEB_BLUETOOTH } from './web-bluetooth';

// Contrat Bluetooth du buzzer : US-FW-024, recopié dans US-ANG-012.
export const BUZZER_SERVICE = '17ace2bd-4c65-40e8-a56d-1dd6de2d238e';
export const IDENTITY = '32978cd4-0cb9-4943-a2ae-befb29ef4546';
export const CONFIGURATION = '7417d50b-571b-4fe2-bf14-79ebb731c87c';
export const RESULT = '197ff8e6-fb4e-408b-b87c-1b15e1fa4266';

export interface BuzzerConfiguration {
    wifiSsid: string;
    wifiPassword: string;
}

export type BuzzerOutcome =
    | { kind: 'cancelled' }
    | { kind: 'saved'; name: string | null; account: string | null };

const textOf = (value: DataView) => new TextDecoder().decode(value);

// La prochaine notification d'une caractéristique, en texte.
const nextNotification = (characteristic: GattCharacteristic) => new Promise<string>(resolve => {
    characteristic.addEventListener('characteristicvaluechanged', () => resolve(textOf(characteristic.value as DataView)), { once: true });
});

@Injectable({ providedIn: 'root' })
export class BuzzerBluetooth {
    private readonly bluetooth = inject(WEB_BLUETOOTH);

    // Choisir un buzzer dans la liste du navigateur puis lui écrire le Wi-Fi (US-ANG-012 CA-9 à CA-15).
    async configure(configuration: BuzzerConfiguration): Promise<BuzzerOutcome> {
        let device: BluetoothPeripheral;
        try {
            // Appelé seulement quand le Bluetooth existe (CA-17 : le bouton est désactivé sinon).
            device = await this.bluetooth!.requestDevice({ filters: [{ services: [BUZZER_SERVICE] }] });
        } catch {
            return { kind: 'cancelled' };
        }
        try {
            return await this.exchange(device, configuration);
        } finally {
            device.gatt?.disconnect();
        }
    }

    private async exchange(device: BluetoothPeripheral, configuration: BuzzerConfiguration): Promise<BuzzerOutcome> {
        const server = await device.gatt!.connect();
        const service = await server.getPrimaryService(BUZZER_SERVICE);
        const identity = JSON.parse(textOf(await (await service.getCharacteristic(IDENTITY)).readValue())) as { account: string | null };
        const result = await service.getCharacteristic(RESULT);
        // Abonné avant d'écrire : le buzzer notifie dès l'écriture reçue.
        const reply = nextNotification(result);
        await result.startNotifications();
        await (await service.getCharacteristic(CONFIGURATION)).writeValueWithResponse(new TextEncoder().encode(JSON.stringify(configuration)));
        await reply;
        return { kind: 'saved', name: device.name ?? null, account: identity.account };
    }
}
