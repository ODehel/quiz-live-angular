import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { WebSocketService } from '../websocket/websocket.service';
import { SERVER_ADDRESS } from '../websocket/websocket.providers';
import { HealthService } from '../health/health.service';
import { APP_VERSION } from './app-version';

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
    protected readonly appVersion = inject(APP_VERSION);
    // Trois états, pas de quatrième : rouge = cause permanente, vert = authentifié, orange = tout le reste.
    protected readonly state = computed<ConnectionState>(() => {
        if (this.webSocket.isDisconnected()) {
            return 'disconnected';
        }
        return this.webSocket.isConnected() ? 'connected' : 'reconnecting';
    });
    protected readonly label = computed(() => LABELS[this.state()]);
    private readonly router = inject(Router);
    // Le fil d'Ariane : « Accueil », puis le fil porté par la route la plus profonde (`data.breadcrumb`), relu à chaque fin de navigation.
    protected readonly breadcrumb = toSignal(
        this.router.events.pipe(filter(event => event instanceof NavigationEnd), map(() => ['Accueil', ...this.trailOfCurrentPage()])),
        { initialValue: [] }
    );

    constructor() {
        this.health.refresh();
        // La création a déjà demandé la version : seul un retour après une coupure vue par cette barre la redemande.
        let previouslyConnected = false;
        let connectionLost = false;
        effect(() => {
            const connected = this.webSocket.isConnected();
            if (connected && connectionLost) {
                this.health.refresh();
            }
            connectionLost = !connected && previouslyConnected;
            previouslyConnected = connected;
        });
    }

    private trailOfCurrentPage(): string[] {
        let route = this.router.routerState.snapshot.root;
        while (route.firstChild) {
            route = route.firstChild;
        }
        return route.data['breadcrumb'] ?? [];
    }
}
