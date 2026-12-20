import { Page } from '@playwright/test';

// Ce que le prochain buzzer choisi répond (contrat de US-FW-024) : son nom, son `identity`, et la notification de `result`
// après l'écriture de `configuration` (`null` : aucune).
export interface NextBuzzer {
    name: string;
    identity: string;
    reply: string | null;
}

// Ce que le faux Bluetooth a vu : les appels dans l'ordre, et le JSON de chaque écriture.
interface SeenByTheBuzzer {
    calls: string[];
    writes: unknown[];
}

interface FakeBluetoothState extends SeenByTheBuzzer {
    next: NextBuzzer;
}

type WithFake = { fakeBluetooth: FakeBluetoothState };

const SERVICE = '17ace2bd-4c65-40e8-a56d-1dd6de2d238e';
const IDENTITY = '32978cd4-0cb9-4943-a2ae-befb29ef4546';
const CONFIGURATION = '7417d50b-571b-4fe2-bf14-79ebb731c87c';
const RESULT = '197ff8e6-fb4e-408b-b87c-1b15e1fa4266';

// Un faux `navigator.bluetooth` injecté avant le chargement de la page : un seul buzzer, filtré sur le service du contrat,
// qui ne notifie `result` qu'aux abonnés déjà inscrits, pendant l'écriture. Aucun vrai Bluetooth n'est touché.
export async function installFakeBluetooth(page: Page, next: NextBuzzer): Promise<void> {
    await page.addInitScript(({ next, uuids }) => {
        const state: FakeBluetoothState = { next, calls: [], writes: [] };
        (window as unknown as WithFake).fakeBluetooth = state;
        const encoded = (text: string) => new DataView(new TextEncoder().encode(text).buffer);
        const requestDevice = async (options: { filters: { services: string[] }[] }) => {
            state.calls.push(`requestDevice ${JSON.stringify(options)}`);
            if (options.filters[0]?.services[0] !== uuids.service) throw new DOMException('No device', 'NotFoundError');
            const buzzer = { ...state.next };
            let notifying = false;
            const result = Object.assign(new EventTarget(), {
                value: undefined as DataView | undefined,
                startNotifications: async () => { state.calls.push('start notifications'); notifying = true; return result; },
            });
            const identity = { readValue: async () => { state.calls.push('read identity'); return encoded(buzzer.identity); } };
            const configuration = {
                writeValueWithResponse: async (value: Uint8Array) => {
                    state.calls.push('write configuration');
                    state.writes.push(JSON.parse(new TextDecoder().decode(value)));
                    if (notifying && buzzer.reply !== null) {
                        result.value = encoded(buzzer.reply);
                        result.dispatchEvent(new Event('characteristicvaluechanged'));
                    }
                },
            };
            const characteristics: Record<string, object> = { [uuids.identity]: identity, [uuids.configuration]: configuration, [uuids.result]: result };
            return {
                name: buzzer.name,
                gatt: {
                    connect: async () => {
                        state.calls.push('connect');
                        return { getPrimaryService: async () => ({ getCharacteristic: async (uuid: string) => characteristics[uuid] }) };
                    },
                    disconnect: () => { state.calls.push('disconnect'); },
                },
            };
        };
        Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice }, configurable: true });
    }, { next, uuids: { service: SERVICE, identity: IDENTITY, configuration: CONFIGURATION, result: RESULT } });
}

// Le buzzer que la liste du navigateur proposera au prochain choix.
export async function offerBuzzer(page: Page, next: NextBuzzer): Promise<void> {
    await page.evaluate(next => { (window as unknown as WithFake).fakeBluetooth.next = next; }, next);
}

// Ce que le faux Bluetooth a vu depuis le chargement de la page.
export async function seenByTheBuzzers(page: Page): Promise<SeenByTheBuzzer> {
    return page.evaluate(() => {
        const { calls, writes } = (window as unknown as WithFake).fakeBluetooth;
        return { calls, writes };
    });
}

// Un navigateur sans Web Bluetooth (Firefox, Safari) : `navigator.bluetooth` n'existe pas.
export async function removeBluetooth(page: Page): Promise<void> {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'bluetooth', { value: undefined, configurable: true });
    });
}
