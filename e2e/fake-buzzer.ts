import { buzzerAccount, HUB_WS_URL, tokenOf } from './hub';

interface HubMessage {
    type: string;
    [field: string]: unknown;
}

interface Waiter {
    type: string;
    resolve: (message: HubMessage) => void;
}

// Un buzzer simulé : un compte seedé du hub (`quiz_buzzer_NN`) sur la WebSocket globale de Node. Il ne fait que ce que le test
// lui dit (voter, buzzer) et le test attend ses messages reçus, jamais un délai.
export class FakeBuzzer {
    private readonly received: HubMessage[] = [];
    private readonly waiters: Waiter[] = [];
    // Les messages d'avant ce rang ont déjà été rendus à une attente : chaque attente lit la suite.
    private cursor = 0;

    private constructor(private readonly socket: WebSocket) {
        socket.addEventListener('message', event => this.receive(JSON.parse(String(event.data)) as HubMessage));
    }

    // Connecte et authentifie le buzzer NN seedé (`buzzerAccount`), résolu à `auth_success`.
    static async connect(number: string): Promise<FakeBuzzer> {
        const { username, password } = buzzerAccount(number);
        const token = await tokenOf(username, password);
        const socket = new WebSocket(HUB_WS_URL);
        await new Promise((resolve, reject) => {
            socket.addEventListener('open', resolve, { once: true });
            socket.addEventListener('error', reject, { once: true });
        });
        const buzzer = new FakeBuzzer(socket);
        socket.send(JSON.stringify({ type: 'auth', token }));
        await buzzer.waitFor('auth_success');
        return buzzer;
    }

    // Le prochain message de ce type, reçu depuis la dernière attente satisfaite (même s'il est arrivé avant l'appel).
    waitFor(type: string): Promise<HubMessage> {
        const index = this.received.findIndex((message, position) => position >= this.cursor && message.type === type);
        if (index >= 0) {
            this.cursor = index + 1;
            return Promise.resolve(this.received[index]);
        }
        return new Promise(resolve => this.waiters.push({ type, resolve }));
    }

    answer(letter: string): void {
        this.send({ type: 'answer', value: letter });
    }

    buzz(): void {
        this.send({ type: 'buzz' });
    }

    close(): void {
        this.socket.close();
    }

    private send(message: HubMessage): void {
        this.socket.send(JSON.stringify(message));
    }

    private receive(message: HubMessage): void {
        this.received.push(message);
        const waiter = this.waiters.findIndex(({ type }) => type === message.type);
        if (waiter >= 0) {
            this.cursor = this.received.length;
            this.waiters.splice(waiter, 1)[0].resolve(message);
        }
    }
}
