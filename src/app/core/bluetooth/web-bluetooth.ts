import { InjectionToken } from '@angular/core';

// Ce que l'application lit de Web Bluetooth. Les types DOM de TypeScript n'en ont rien ; ces quelques membres
// évitent une dépendance de plus (`@types/web-bluetooth`) pour cinq appels.
export interface GattCharacteristic extends EventTarget {
    readonly value?: DataView;
    readValue(): Promise<DataView>;
    startNotifications(): Promise<unknown>;
    writeValueWithResponse(value: BufferSource): Promise<void>;
}

interface GattService {
    getCharacteristic(uuid: string): Promise<GattCharacteristic>;
}

interface GattServer {
    getPrimaryService(uuid: string): Promise<GattService>;
}

export interface BluetoothPeripheral {
    readonly name?: string;
    readonly gatt?: { connect(): Promise<GattServer>; disconnect(): void };
}

export interface WebBluetooth {
    requestDevice(options: { filters: { services: string[] }[] }): Promise<BluetoothPeripheral>;
}

export const WEB_BLUETOOTH = new InjectionToken<WebBluetooth | null>('WebBluetooth', {
    providedIn: 'root',
    factory: () => (navigator as Navigator & { bluetooth?: WebBluetooth }).bluetooth ?? null,
});
