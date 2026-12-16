import { environment } from '../src/environments/environment.development';
import { HUB_WS_URL, tokenOf } from './hub';

// Un second client du compte administrateur : une WebSocket authentifiée comme l'application, que le hub traite comme une
// nouvelle connexion administrateur (US-009 CA-17). Le test sait si le hub l'a fermée et avec quel code.
export class SecondAdmin {
    private closeCode: number | undefined;

    private constructor(private readonly socket: WebSocket) {
        socket.addEventListener('close', ({ code }) => { this.closeCode = code; });
    }

    // Connecte et authentifie le compte administrateur d'`environment.development.ts`, résolu à `auth_success`.
    static async connect(): Promise<SecondAdmin> {
        const token = await tokenOf(environment.username, environment.password);
        const socket = new WebSocket(HUB_WS_URL);
        const authenticated = new Promise<void>((resolve, reject) => {
            socket.addEventListener('message', ({ data }) => {
                if ((JSON.parse(String(data)) as { type?: unknown }).type === 'auth_success') {
                    resolve();
                }
            });
            socket.addEventListener('close', () => reject(new Error('the second admin was closed before auth_success')), { once: true });
            socket.addEventListener('error', () => reject(new Error('the second admin WebSocket failed')), { once: true });
        });
        socket.addEventListener('open', () => socket.send(JSON.stringify({ type: 'auth', token })), { once: true });
        await authenticated;
        return new SecondAdmin(socket);
    }

    // Le code de fermeture reçu du hub ; `undefined` tant que la socket vit.
    closedWith(): number | undefined {
        return this.closeCode;
    }

    close(): void {
        this.socket.close();
    }
}
