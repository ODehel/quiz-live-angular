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
    private dropped: string | undefined;
    private refusing = false;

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

    // Le prochain message de ce type que le hub envoie à l'application n'arrive jamais : l'écran reste en retard sur le hub.
    dropNextFromHub(type: string): void {
        this.dropped = type;
    }

    // La coupure d'un réseau : les deux moitiés de la connexion tombent, l'application se reconnecte (nouveau `open`) et le hub la retrouve comme un administrateur qui revient.
    async cutConnection(): Promise<void> {
        if (this.page === undefined || this.server === undefined) {
            throw new Error('the page has no WebSocket to the hub yet');
        }
        await this.server.close({ code: 1001 });
        await this.page.close({ code: 1001 });
    }

    // Une coupure qui dure : les deux moitiés tombent, puis chaque reconnexion de l'application est refusée tant que `restoreNetwork()` n'est pas
    // appelé. Le hub, lui, continue : un test peut le changer (REST) pendant la coupure.
    async cutNetwork(): Promise<void> {
        this.refusing = true;
        await this.cutConnection();
    }

    // Le réseau revient : la prochaine reconnexion de l'application (son délai de reprise, 1 à 2 s au début) rejoint le hub.
    restoreNetwork(): void {
        this.refusing = false;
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
        if (this.refusing) {
            void page.close({ code: 1001 });
            return;
        }
        const server = page.connectToServer();
        this.server = server;
        this.page = page;
        server.onMessage(data => {
            if (this.dropped !== undefined && typeOf(data) === this.dropped) {
                this.dropped = undefined;
            } else {
                page.send(data);
            }
        });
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
