import { Page, WebSocketRoute } from '@playwright/test';
import { APP_WS_URL } from './hub';

interface Hold {
    type: string;
    retained: (command: HeldCommand) => void;
}

// Un message de l'application que le proxy a gardé : il part vers le hub à `release()`, jamais avant.
export interface HeldCommand {
    release(): void;
}

// La WebSocket de la page vers le vrai hub, proxifiée : tout passe tel quel, sauf le message qu'un test demande de retenir
// (`holdNext`), et le test peut parler au hub par cette même connexion (`sendToHub`), comme l'administrateur que le hub
// connaît (un second administrateur évincerait le premier). À installer avant la navigation.
export class HubSocketProxy {
    private server: WebSocketRoute | undefined;
    private page: WebSocketRoute | undefined;
    private hold: Hold | undefined;

    static async install(page: Page): Promise<HubSocketProxy> {
        const proxy = new HubSocketProxy();
        await page.routeWebSocket(APP_WS_URL, page => proxy.open(page));
        return proxy;
    }

    // Retient le prochain message de ce type envoyé par l'application ; rendu quand il est retenu. Les messages suivants
    // passent normalement.
    holdNext(type: string): Promise<HeldCommand> {
        return new Promise(retained => {
            this.hold = { type, retained };
        });
    }

    sendToHub(message: { type: string }): void {
        if (this.server === undefined) {
            throw new Error('the page has no WebSocket to the hub yet');
        }
        this.server.send(JSON.stringify(message));
    }

    // Un message du hub que le vrai hub n'enverrait pas ici (une défaillance qu'on ne sait pas provoquer), remis à la page comme s'il venait de lui.
    sendToPage(message: { type: string; [field: string]: unknown }): void {
        if (this.page === undefined) {
            throw new Error('the page has no WebSocket to the hub yet');
        }
        this.page.send(JSON.stringify(message));
    }

    private open(page: WebSocketRoute): void {
        const server = page.connectToServer();
        this.server = server;
        this.page = page;
        page.onMessage(data => {
            const hold = this.hold;
            if (hold !== undefined && typeOf(data) === hold.type) {
                this.hold = undefined;
                hold.retained({ release: () => server.send(data) });
            } else {
                server.send(data);
            }
        });
    }
}

function typeOf(data: string | Buffer): unknown {
    return (JSON.parse(String(data)) as { type?: unknown }).type;
}
