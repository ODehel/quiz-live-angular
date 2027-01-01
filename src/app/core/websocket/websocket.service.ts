import { signal } from "@angular/core";
import { Observable, Subject } from "rxjs";
import { messageType } from "./message-type";

export interface TokenProvider {
  getToken(): string | null;
  refresh(): Promise<void>;
}

export type ErrorCause = 'session-replaced' | 'connection-lost' | 'invalid-token';

export interface ErrorNavigator {
  goToError(cause: ErrorCause): void;
}
export interface SocketLike {
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  send(message: string): void;
  close(code?: number, reason?: string): void;
}

export type SystemSoundId = 'WAITING' | 'SUSPENSE';

// Le média d'une question tel que le protocole le nomme : l'`audio` de l'upload y devient `sound` (hub US-016 CA-42).
export type AnnouncedMedia = 'image' | 'sound';

export type OutboundMessage =
  | {
    readonly type:
      | 'request_game_state'
      | 'trigger_title'
      | 'trigger_choices'
      | 'trigger_correction'
      | 'trigger_next_question'
      | 'trigger_intermediate_ranking'
      | 'validate_answer'
      | 'invalidate_answer';
  }
  // Sans `targets` : broadcast à tous les buzzers (US-ANG-005 CA-12, CA-13).
  | { readonly type: 'trigger_system_sound'; readonly sound_id: SystemSoundId }
  // L'image ou le son de la question à venir, aux buzzers et à l'admin (hub US-016 CA-41, CA-42).
  | { readonly type: 'trigger_media'; readonly media: AnnouncedMedia }
  // Sans `targets` : broadcast à tous les buzzers ; sinon les noms des buzzers visés (US-ANG-005 CA-16, CA-17).
  | { readonly type: 'play_sound'; readonly sound_id: string; readonly targets?: readonly string[] };

export type WebSocketCtor =new (url: string) => SocketLike;

// Fermetures décidées par le hub qu'aucune reprise ne résout : page d'erreur, pas de reconnexion.
const TERMINAL_CLOSE_CAUSES: Readonly<Partial<Record<number, ErrorCause>>> = {
  4001: 'invalid-token',
  4004: 'session-replaced'
};

const REFRESH_MAX_ATTEMPTS = 3;
const REFRESH_RETRY_DELAY_MS = 5000;

export class WebSocketService {
  private attempt: number = 0;
  private readonly closedSockets = new WeakSet<SocketLike>();
  // Sockets dont une boucle de relances tourne : une annonce reçue entre-temps est ignorée.
  private readonly refreshingSockets = new WeakSet<SocketLike>();
  // Sockets ouvertes : une écriture avant l'ouverture (ou après la fermeture) ne part pas, ou se perd sans bruit selon le navigateur.
  private readonly openedSockets = new WeakSet<SocketLike>();
  private currentSocket?: SocketLike;
  private readonly _messages$ = new Subject<string>();
  readonly messages$: Observable<string> = this._messages$.asObservable();
  private readonly _isConnected = signal(false);
  private readonly _isReconnecting = signal(false);
  private readonly _isDisconnected = signal(false);
  readonly isConnected = this._isConnected.asReadonly();
  readonly isReconnecting = this._isReconnecting.asReadonly();
  readonly isDisconnected = this._isDisconnected.asReadonly();

  constructor(
    private readonly webSocketConstructor: WebSocketCtor,
    private readonly wsUrl: string,
    private readonly tokenProvider: TokenProvider,
    private readonly errorNavigator: ErrorNavigator
  ) { }

  connect(): void {
    this._isReconnecting.set(true);
    let websocket: SocketLike;
    try {
      websocket = new this.webSocketConstructor(this.wsUrl);
    } catch {
      // Cause permanente (adresse invalide) : page d'erreur, aucune reprise.
      this.currentSocket = undefined;
      this._isReconnecting.set(false);
      this._isDisconnected.set(true);
      this.errorNavigator.goToError('connection-lost');
      return;
    }
    this.currentSocket = websocket;

    websocket.onmessage = (event) => {
      this._messages$.next(event.data);
      if (this.isAuthSuccess(event.data)) {
        this.attempt = 0;
        this._isConnected.set(true);
        this._isReconnecting.set(false);
      }
      if (this.isTokenExpiringSoon(event.data)) {
        if (!this.refreshingSockets.has(websocket)) {
          this.refreshingSockets.add(websocket);
          this.refreshAndSend(websocket);
        }
      }
    };
    websocket.onclose = async (event) => {
      this.closedSockets.add(websocket);
      this._isConnected.set(false);
      const terminalCause = TERMINAL_CLOSE_CAUSES[event.code];
      if (terminalCause) {
        this._isReconnecting.set(false);
        this.errorNavigator.goToError(terminalCause);
        return;
      }
      this._isReconnecting.set(true);
      if (event.code === 4002 && !(await this.refreshAfterExpiryClose())) {
        // Un token expiré qu'on ne sait pas renouveler serait refusé de nouveau : on s'arrête (US-ANG-010 CA-8).
        this._isReconnecting.set(false);
        this._isDisconnected.set(true);
        this.errorNavigator.goToError('connection-lost');
        return;
      }
      setTimeout(() => this.connect(), this.backOffDelay(this.attempt));
      this.attempt++;
    };

    websocket.onopen = () => {
      this.openedSockets.add(websocket);
      websocket.send(this.tokenMessage('auth'));
    };
  }

  // Vrai seulement si le message est parti sur une socket ouverte : l'appelant ne doit rien changer à l'écran pour une commande qui n'est pas partie.
  send(message: OutboundMessage): boolean {
    const socket = this.currentSocket;
    if (socket === undefined || !this.openedSockets.has(socket) || this.isClosed(socket)) return false;
    socket.send(JSON.stringify(message));
    return true;
  }

  // Vrai dès qu'un refresh aboutit ; faux après REFRESH_MAX_ATTEMPTS échecs espacés de REFRESH_RETRY_DELAY_MS.
  private async refreshAfterExpiryClose(): Promise<boolean> {
    for (let attempt = 1; attempt <= REFRESH_MAX_ATTEMPTS; attempt++) {
      try {
        await this.tokenProvider.refresh();
        return true;
      } catch {
        if (attempt < REFRESH_MAX_ATTEMPTS) {
          await new Promise<void>((resolve) => setTimeout(resolve, REFRESH_RETRY_DELAY_MS));
        }
      }
    }
    return false;
  }

  private refreshAndSend(websocket: SocketLike, attempt: number = 1): void {
    if (this.isClosed(websocket)) return;
    this.tokenProvider.refresh()
      .then(() => {
        if (!this.isClosed(websocket)) websocket.send(this.tokenMessage('auth_refresh'));
        this.refreshingSockets.delete(websocket);
      })
      .catch(() => {
        if (this.isClosed(websocket)) return;
        if (attempt < REFRESH_MAX_ATTEMPTS) {
          setTimeout(() => this.refreshAndSend(websocket, attempt + 1), REFRESH_RETRY_DELAY_MS);
        } else {
          websocket.close(1000, 'Token refresh failed');
        }
      });
  }

  private isClosed(websocket: SocketLike): boolean {
    return this.closedSockets.has(websocket);
  }

  private tokenMessage(type: 'auth' | 'auth_refresh'): string {
    return JSON.stringify({ type, token: this.tokenProvider.getToken() });
  }

  private isAuthSuccess(data: string): boolean {
    return messageType(data) === 'auth_success';
  }

  private isTokenExpiringSoon(data: string): boolean {
    return messageType(data) === 'token_expiring_soon';
  }

  private backOffDelay(attempt: number): number {
    return Math.min(Math.pow(2, attempt) * 1000, 30000);
  }
}