import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { WebSocketService } from '../websocket/websocket.service';
import { SERVER_ADDRESS } from '../websocket/websocket.providers';
import { HealthService } from '../health/health.service';

type ConnectionState = 'connected' | 'reconnecting' | 'disconnected';

const LABELS: Record<ConnectionState, string> = {
    connected: 'Connecté',
    reconnecting: 'Reconnexion…',
    disconnected: 'Déconnecté'
};

@Component({
    selector: 'app-top-bar',
    templateUrl: './top-bar.html',
    styleUrl: './top-bar.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class TopBar {
    private readonly webSocket = inject(WebSocketService);
    protected readonly address = inject(SERVER_ADDRESS);
    private readonly health = inject(HealthService);
    protected readonly hubVersion = this.health.hubVersion;
    // Trois états, pas de quatrième : rouge = cause permanente, vert = authentifié, orange = tout le reste.
    protected readonly state = computed<ConnectionState>(() => {
        if (this.webSocket.isDisconnected()) {
            return 'disconnected';
        }
        return this.webSocket.isConnected() ? 'connected' : 'reconnecting';
    });
    protected readonly label = computed(() => LABELS[this.state()]);

    constructor() {
        this.health.refresh();
        // La création a déjà demandé la version : seul un retour après une coupure vue par cette barre la redemande.
        let previouslyConnected = false;
        let connectionLost = false;
        effect(() => {
            const connected = this.webSocket.isConnected();
            if (connected && connectionLost) {
                untracked(() => this.health.refresh());
            }
            connectionLost = !connected && previouslyConnected;
            previouslyConnected = connected;
        });
    }
}
