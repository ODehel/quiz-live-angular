import { buzzerAccount, HUB_WS_URL, tokenOf } from './hub';
import { pinHubCertificate } from './hub-certificate';

interface HubMessage {
    type: string;
    [field: string]: unknown;
}

interface Waiter {
    type: string;
    resolve: (message: HubMessage) => void;
    reject: (error: Error) => void;
}

// Un buzzer simulé : un compte seedé du hub (`quiz_buzzer_NN`) sur la WebSocket globale de Node. Il ne fait que ce que le test
// lui dit (voter, buzzer) et le test attend ses messages reçus, jamais un délai.
export class FakeBuzzer {
    private readonly received: HubMessage[] = [];
    private readonly waiters: Waiter[] = [];
    // Par type : les messages de ce type d'avant ce rang ont déjà été rendus à une attente. Un message d'un autre type reste
    // disponible pour la prochaine attente de son type.
    private readonly cursors = new Map<string, number>();
    // Pourquoi la socket ne recevra plus rien (fermée ou en erreur) ; `undefined` tant qu'elle vit.
    private ended: string | undefined;

    private constructor(private readonly username: string, private readonly socket: WebSocket) {
        socket.addEventListener('message', event => this.receive(JSON.parse(String(event.data)) as HubMessage));
        socket.addEventListener('close', ({ code }) => this.end(`socket closed (code ${code})`));
        socket.addEventListener('error', () => this.end('socket error'));
    }

    // Contrôle le certificat du hub (`pinHubCertificate`), puis connecte et authentifie le buzzer NN seedé (`buzzerAccount`), résolu à `auth_success`.
    static async connect(number: string): Promise<FakeBuzzer> {
        const { username, password } = buzzerAccount(number);
        await pinHubCertificate();
        const token = await tokenOf(username, password);
        const socket = new WebSocket(HUB_WS_URL);
        await new Promise((resolve, reject) => {
            socket.addEventListener('open', resolve, { once: true });
            socket.addEventListener('error', () => reject(new Error(`${username}: the WebSocket did not open`)), { once: true });
        });
        const buzzer = new FakeBuzzer(username, socket);
        socket.send(JSON.stringify({ type: 'auth', token }));
        await buzzer.waitFor('auth_success');
        return buzzer;
    }

    // Le prochain message de ce type pas encore rendu à une attente (même s'il est arrivé avant l'appel). Rejeté si la socket
    // se ferme ou tombe en erreur avant de l'avoir reçu.
    waitFor(type: string): Promise<HubMessage> {
        const from = this.cursors.get(type) ?? 0;
        const index = this.received.findIndex((message, position) => position >= from && message.type === type);
        if (index >= 0) {
            this.cursors.set(type, index + 1);
            return Promise.resolve(this.received[index]);
        }
        if (this.ended !== undefined) {
            return Promise.reject(this.endedError(type));
        }
        return new Promise((resolve, reject) => this.waiters.push({ type, resolve, reject }));
    }

    // Un aller-retour avec le hub : tout ce que le hub avait déjà envoyé à ce buzzer est arrivé quand il rend la main (les messages
    // d'une socket arrivent dans l'ordre). À lancer avant de lire `receivedTypes()` pour prouver qu'un message n'est PAS venu.
    async roundTrip(): Promise<void> {
        // Le `game_state_sync` de la réponse, pas un plus ancien.
        this.cursors.set('game_state_sync', this.received.length);
        const sync = this.waitFor('game_state_sync');
        this.send({ type: 'request_game_state' });
        await sync;
    }

    // Les types des messages reçus depuis la connexion, dans leur ordre d'arrivée (`auth_success` compris).
    receivedTypes(): string[] {
        return this.received.map(({ type }) => type);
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
            this.cursors.set(message.type, this.received.length);
            this.waiters.splice(waiter, 1)[0].resolve(message);
        }
    }

    private end(reason: string): void {
        this.ended ??= reason;
        this.waiters.splice(0).forEach(({ type, reject }) => reject(this.endedError(type)));
    }

    private endedError(type: string): Error {
        return new Error(`${this.username}: ${this.ended} while waiting for '${type}'`);
    }
}
