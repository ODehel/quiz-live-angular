import { GattCharacteristic, WebBluetooth } from './web-bluetooth';
import { BUZZER_SERVICE, CONFIGURATION, IDENTITY, RESULT } from './buzzer-bluetooth';

const encoded = (text: string) => new DataView(new TextEncoder().encode(text).buffer);

// Un faux buzzer derrière un faux `navigator.bluetooth` : il répond au contrat de US-FW-024 et note chaque appel, dans l'ordre.
// Ses réglages publics décident de ce que le prochain choix rencontre.
export class FakeBuzzer {
    // Ce que fait la liste du navigateur : `pick` choisit ce buzzer, `close` la ferme sans choix (NotFoundError), `refuse` lève une autre erreur.
    chooser: 'pick' | 'close' | 'refuse' = 'pick';
    name: string | undefined = 'BuzzOLive-6AC1';
    connects = true;
    // Une étape du contrat qui ne répond jamais : la connexion GATT ou la lecture d'`identity` ; `null` : aucune.
    silent: 'connect' | 'read identity' | null = null;
    identity = '{"account":"quiz_buzzer_03"}';
    // Ce que `result` notifie pendant l'écriture, aux seuls abonnés déjà inscrits ; `null` : rien.
    reply: string | null = '{"saved":true}';
    readonly calls: string[] = [];
    readonly writes: unknown[] = [];

    readonly bluetooth: WebBluetooth = {
        requestDevice: async options => {
            this.calls.push(`requestDevice ${JSON.stringify(options)}`);
            if (this.chooser === 'close') throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError');
            if (this.chooser === 'refuse') throw new DOMException('Bluetooth adapter not available.', 'NotSupportedError');
            return {
                name: this.name,
                gatt: {
                    connect: async () => this.connect(),
                    disconnect: () => { this.calls.push('disconnect'); },
                },
            };
        },
    };

    private async connect() {
        this.calls.push('connect');
        if (this.silent === 'connect') return new Promise<never>(() => {});
        if (!this.connects) throw new DOMException('GATT Server is disconnected.', 'NetworkError');
        const result = this.resultCharacteristic();
        const characteristics: Record<string, GattCharacteristic> = {
            [IDENTITY]: this.characteristic({ readValue: async () => {
                this.calls.push('read identity');
                if (this.silent === 'read identity') return new Promise<never>(() => {});
                return encoded(this.identity);
            } }),
            [CONFIGURATION]: this.characteristic({
                writeValueWithResponse: async value => {
                    const text = new TextDecoder().decode(value as Uint8Array);
                    this.calls.push('write configuration');
                    this.writes.push(JSON.parse(text));
                    if (this.reply !== null) result.notify(this.reply);
                },
            }),
            [RESULT]: result.characteristic,
        };
        return {
            getPrimaryService: async (uuid: string) => {
                if (uuid !== BUZZER_SERVICE) throw new DOMException('No Services matching UUID found.', 'NotFoundError');
                return { getCharacteristic: async (id: string) => characteristics[id] };
            },
        };
    }

    private resultCharacteristic() {
        const characteristic = this.characteristic({
            startNotifications: async () => { this.calls.push('start notifications'); notifying = true; return characteristic; },
        });
        let notifying = false;
        const notify = (text: string) => {
            if (!notifying) return;
            Object.defineProperty(characteristic, 'value', { value: encoded(text), configurable: true });
            characteristic.dispatchEvent(new Event('characteristicvaluechanged'));
        };
        return { characteristic, notify };
    }

    private characteristic(members: Partial<GattCharacteristic>): GattCharacteristic {
        const unexpected = async () => { throw new Error('not part of the contract'); };
        return Object.assign(new EventTarget(), {
            readValue: unexpected,
            startNotifications: unexpected,
            writeValueWithResponse: unexpected,
            ...members,
        });
    }
}
