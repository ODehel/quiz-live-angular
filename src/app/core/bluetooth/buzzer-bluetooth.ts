import { Injectable, inject } from '@angular/core';
import { WEB_BLUETOOTH } from './web-bluetooth';

// Contrat Bluetooth du buzzer : US-FW-024, recopié dans US-ANG-012.
export const BUZZER_SERVICE = '17ace2bd-4c65-40e8-a56d-1dd6de2d238e';
export const IDENTITY = '32978cd4-0cb9-4943-a2ae-befb29ef4546';
export const CONFIGURATION = '7417d50b-571b-4fe2-bf14-79ebb731c87c';
export const RESULT = '197ff8e6-fb4e-408b-b87c-1b15e1fa4266';

export interface BuzzerConfiguration {
    wifiSsid: string;
    wifiPassword: string;
}

export type BuzzerOutcome = { kind: 'cancelled' };

@Injectable({ providedIn: 'root' })
export class BuzzerBluetooth {
    private readonly bluetooth = inject(WEB_BLUETOOTH);

    async configure(configuration: BuzzerConfiguration): Promise<BuzzerOutcome> {
        void configuration;
        await this.bluetooth?.requestDevice({ filters: [{ services: [BUZZER_SERVICE] }] }).catch(() => null);
        return { kind: 'cancelled' };
    }
}
