import { WebSocketService } from './websocket.service';
import { ClosingFakeSocket, FakeSocket } from './websocket.test-helpers';

describe("WebSocket service", () => {
    let callCount: number;
    let capturedSocket: FakeSocket | undefined;
    let service: WebSocketService;
    let fakeTokenProvider: {
        getToken: ReturnType<typeof vi.fn<() => string | null>>;
        refresh: ReturnType<typeof vi.fn<() => Promise<void>>>;
    };
    let fakeErrorNavigator: { goToError: ReturnType<typeof vi.fn<() => void>> };
    beforeEach(() => {
        callCount = 0;
        FakeSocket.instances = [];
        const register = (socket: FakeSocket): void => { capturedSocket = socket; };
        const ctor = class extends ClosingFakeSocket {
            constructor(url: string) {
                super(url);
                register(this);
                callCount++;
            }
        };
        fakeTokenProvider = {
            getToken: vi.fn<() => string | null>(() => 'fake-jwt'),
            refresh: vi.fn<() => Promise<void>>(() => Promise.resolve())
        };
        fakeErrorNavigator = { goToError: vi.fn<() => void>() };
        service = new WebSocketService(ctor, 'ws://test/ws', fakeTokenProvider, fakeErrorNavigator);
    });
    it("should setup the url", () => {
        service.connect();
        expect(capturedSocket!.url).toBe('ws://test/ws');
    });
    it("should not send anything before the socket is open", () => {
        service.connect();
        expect(capturedSocket!.sentMessage).toBeUndefined();
    });
    it("should send auth as type", () => {
        service.connect();
        capturedSocket!.simulateOpen();
        expect(JSON.parse(capturedSocket!.sentMessage!).type).toBe("auth");
    });
    it("should send a message on the open connection as JSON", () => {
        service.connect();
        capturedSocket!.simulateOpen();
        service.send({ type: 'request_game_state' });
        expect(JSON.parse(capturedSocket!.sentMessage!)).toEqual({ type: 'request_game_state' });
    });
    it("should report that the message left on the open connection", () => {
        service.connect();
        capturedSocket!.simulateOpen();
        expect(service.send({ type: 'request_game_state' })).toBe(true);
    });
    it("should not write on a socket that is not open yet, and say so", () => {
        service.connect();
        const sentBefore = capturedSocket!.sent.length;
        expect(service.send({ type: 'trigger_title' })).toBe(false);
        expect(capturedSocket!.sent.length).toBe(sentBefore);
    });
    it("should not write on a socket the hub closed, and say so", () => {
        service.connect();
        capturedSocket!.simulateOpen();
        const closed = capturedSocket!;
        closed.simulateClose(1006);
        const sentBefore = closed.sent.length;
        expect(service.send({ type: 'trigger_title' })).toBe(false);
        expect(closed.sent.length).toBe(sentBefore);
    });
    it("should send the token", () => {
        service.connect();
        capturedSocket!.simulateOpen();
        expect(JSON.parse(capturedSocket!.sentMessage!).token).toBe('fake-jwt');
    });
    it("should read the token when the socket opens, not when it is created", () => {
        service.connect();
        fakeTokenProvider.getToken.mockReturnValue('late-jwt');

        capturedSocket!.simulateOpen();

        expect(JSON.parse(capturedSocket!.sentMessage!).token).toBe('late-jwt');
    });
    it("should emit incoming messages", () => {
        service.connect();
        let received: string | undefined;
        service.messages$.subscribe((m) => received = m);

        capturedSocket!.simulateMessage('{"type":"auth_success"}');

        expect(received).toBe('{"type":"auth_success"}');
    });
    it("should still emit a message that is not JSON", () => {
        service.connect();
        let received: string | undefined;
        service.messages$.subscribe((m) => received = m);

        expect(() => capturedSocket!.simulateMessage('not json')).not.toThrow();

        expect(received).toBe('not json');
    });
    it("should refresh the token when the hub announces its expiry", () => {
        service.connect();

        capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');

        expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(1);
    });
    it("should send the refreshed token to the hub on the open connection", async () => {
        service.connect();
        capturedSocket!.simulateOpen();
        fakeTokenProvider.refresh.mockImplementation(async () => {
            fakeTokenProvider.getToken.mockReturnValue('new-jwt');
        });

        capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
        await new Promise<void>((resolve) => setTimeout(resolve, 0));

        expect(JSON.parse(capturedSocket!.sentMessage!)).toEqual({ type: 'auth_refresh', token: 'new-jwt' });
    });
    // Un refresh qui échoue arme un réessai de 5 s, puis la fermeture et la reconnexion du service :
    // sous temps réel, ces minuteurs se déclencheraient dans les specs suivantes, qui partagent le
    // worker (`isolate: false`) et `FakeSocket.instances`. Le temps simulé les abandonne avec le test.
    describe("when the token refresh fails", () => {
        beforeEach(() => vi.useFakeTimers());
        afterEach(() => vi.useRealTimers());
        it("should stay silent when the token refresh fails after the expiry announcement", async () => {
            // Fonction nue, pas un spy : vi.fn() attache un gestionnaire aux promesses qu'il retourne
            // et masquerait un rejet non capturé.
            let refreshCalls = 0;
            Object.assign(fakeTokenProvider, {
                refresh: () => {
                    refreshCalls++;
                    return Promise.reject(new Error('network down'));
                }
            });
            service.connect();

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(0);

            expect(refreshCalls).toBe(1);
        });
        it("should not send a token to the hub when the refresh fails", async () => {
            service.connect();
            capturedSocket!.simulateOpen();
            fakeTokenProvider.refresh.mockImplementation(() => Promise.reject(new Error('network down')));

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(0);

            expect(JSON.parse(capturedSocket!.sentMessage!).type).toBe('auth');
        });
    });
    describe("when opening the socket throws", () => {
        let openAttempts: number;
        let failNextOpenings: boolean;
        let failingService: WebSocketService;
        const sockets: ClosingFakeSocket[] = [];
        beforeEach(() => {
            vi.useFakeTimers();
            openAttempts = 0;
            failNextOpenings = true;
            sockets.length = 0;
            const ctor = class extends ClosingFakeSocket {
                constructor(url: string) {
                    openAttempts++;
                    if (failNextOpenings) throw new TypeError('invalid url');
                    super(url);
                    sockets.push(this);
                }
            };
            failingService = new WebSocketService(ctor, 'not a url', fakeTokenProvider, fakeErrorNavigator);
        });
        afterEach(() => vi.useRealTimers());
        it("should not let the exception out of connect()", () => {
            expect(() => failingService.connect()).not.toThrow();
        });
        it("should report the connection error to the error page", () => {
            failingService.connect();

            expect(fakeErrorNavigator.goToError).toHaveBeenCalledTimes(1);
            expect(fakeErrorNavigator.goToError).toHaveBeenCalledWith('connection-lost');
        });
        it("should not try to open the socket again", async () => {
            failingService.connect();

            await vi.advanceTimersByTimeAsync(120000);

            expect(openAttempts).toBe(1);
        });
        it("should report the connection error and stop when the reconnection throws", async () => {
            failNextOpenings = false;
            failingService.connect();
            failNextOpenings = true;
            sockets[0].simulateClose(1006);

            await vi.advanceTimersByTimeAsync(120000);

            expect(fakeErrorNavigator.goToError).toHaveBeenCalledTimes(1);
            expect(fakeErrorNavigator.goToError).toHaveBeenCalledWith('connection-lost');
            expect(openAttempts).toBe(2);
        });
        it("should not send on the closed socket of before when the reconnection throws", async () => {
            failNextOpenings = false;
            failingService.connect();
            failNextOpenings = true;
            sockets[0].simulateClose(1006);
            await vi.advanceTimersByTimeAsync(1000);

            failingService.send({ type: 'request_game_state' });

            expect(sockets[0].sent).toEqual([]);
        });
        it("should ignore send() when no socket was ever opened", () => {
            failingService.connect();

            expect(() => failingService.send({ type: 'request_game_state' })).not.toThrow();
        });
    });
    describe("under simulated time", () => {
        beforeEach(() => vi.useFakeTimers());
        afterEach(() => vi.useRealTimers());
        it("should not reconnect before a delay elapses", () => {
            service.connect();
            capturedSocket!.simulateClose();

            // assertion 1 : rien ne s'est encore reconnecté
            expect(callCount).toBe(1);

            vi.advanceTimersByTime(1000);

            // assertion 2 : maintenant, oui
            expect(callCount).toBe(2);
        });
        it("should send on the connection opened by the reconnection", () => {
            service.connect();
            const first = capturedSocket!;
            first.simulateClose();
            vi.advanceTimersByTime(1000);
            const second = capturedSocket!;
            second.simulateOpen();

            service.send({ type: 'request_game_state' });

            expect(first.sentMessage).toBeUndefined();
            expect(JSON.parse(second.sentMessage!)).toEqual({ type: 'request_game_state' });
        });
        it("should reconnect after exponential delay", () => {
            service.connect();
            capturedSocket!.simulateClose();

            expect(callCount).toBe(1);

            vi.advanceTimersByTime(1000);
            expect(callCount).toBe(2);

            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(1000);
            expect(callCount).toBe(2);

            vi.advanceTimersByTime(1000);
            expect(callCount).toBe(3);
        });
        it("should cap the reconnection delay at 30 seconds", () => {
            service.connect();

            // Monte attempt de 0 à 5 : encaisse 5 fermetures, chaque délai écoulé.
            for (let i = 0; i < 5; i++) {
                capturedSocket!.simulateClose();
                vi.advanceTimersByTime(Math.pow(2, i) * 1000);   // 1000, 2000, 4000, 8000, 16000
            }
            expect(callCount).toBe(6);          // 1 connexion initiale + 5 reconnexions

            // 6e fermeture (attempt = 5) : exponentiel pur armerait 32000, le contrat plafonne à 30000.
            capturedSocket!.simulateClose();

            vi.advanceTimersByTime(29999);
            expect(callCount).toBe(6);          // borne basse : rien avant 30000 (tue tout plafond < 30000)

            vi.advanceTimersByTime(1);          // total 30000
            expect(callCount).toBe(7);          // ← MORD : plafonné reconnecte, 32000 dormirait encore
        });
        it("should restart the reconnection delay at 1 second once the hub accepts the session", () => {
            service.connect();

            // Deux coupures sans aboutir : attempt monte à 2 (délais 1 s puis 2 s).
            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(1000);
            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(2000);
            expect(callCount).toBe(3);

            // Le hub accepte la session : la série d'échecs est terminée.
            capturedSocket!.simulateMessage('{"type":"auth_success"}');

            // Nouvelle coupure : sans remise à zéro, le délai serait 4 s.
            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(1000);

            expect(callCount).toBe(4);
        });
        it("should keep the reconnection delay growing when the hub sends any other message", () => {
            service.connect();

            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(1000);
            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(2000);
            expect(callCount).toBe(3);

            capturedSocket!.simulateMessage('{"type":"game_state_sync"}');

            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(1000);
            expect(callCount).toBe(3);          // le délai reste 4 s

            vi.advanceTimersByTime(3000);
            expect(callCount).toBe(4);
        });
        it("should keep the reconnection delay growing when the hub sends a message that is not JSON", () => {
            service.connect();

            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(1000);
            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(2000);
            expect(callCount).toBe(3);

            capturedSocket!.simulateMessage('not json');

            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(1000);

            expect(callCount).toBe(3);
        });
        it("should send the current token on reconnection", () => {
            service.connect();
            fakeTokenProvider.getToken.mockReturnValue('refreshed-jwt');

            capturedSocket!.simulateClose();
            vi.advanceTimersByTime(1000);
            capturedSocket!.simulateOpen();

            expect(JSON.parse(capturedSocket!.sentMessage!).token).toBe('refreshed-jwt');
        });
        it("should refresh the token when the server closes with 4002", () => {
            service.connect();
            capturedSocket!.simulateClose(4002);

            expect(fakeTokenProvider.refresh).toHaveBeenCalled();
        });
        it("should not reconnect until the token refresh has completed after a 4002 close", async () => {
            service.connect();

            // Promesse CONTRÔLÉE : refresh reste en vol jusqu'à ce que le test la résolve.
            let resolveRefresh!: () => void;
            fakeTokenProvider.refresh = vi.fn(() =>
                new Promise<void>((resolve) => {
                    resolveRefresh = () => {
                        fakeTokenProvider.getToken.mockReturnValue('refreshed-jwt');
                        resolve();
                    };
                })
            );

            capturedSocket!.simulateClose(4002);

            // Instantané 1 : refresh EN VOL. On avance le temps.
            // Prod correcte (await) : onclose bloqué → aucun setTimeout armé → pas de reconnexion.
            // Prod fautive (sans await) : setTimeout déjà armé → reconnecte → callCount passe à 2.
            await vi.advanceTimersByTimeAsync(1000);
            expect(callCount).toBe(1);   // ← MORD : sans await, ce serait 2

            // Instantané 2 : le refresh aboutit. Le token devient frais, le setTimeout s'arme.
            resolveRefresh();
            await vi.advanceTimersByTimeAsync(1000);

            expect(callCount).toBe(2);
            capturedSocket!.simulateOpen();
            expect(JSON.parse(capturedSocket!.sentMessage!).token).toBe('refreshed-jwt');
        });
        it("should retry the token refresh every 5 seconds, without reconnecting, when it fails after a 4002 close", async () => {
            fakeTokenProvider.refresh.mockRejectedValue(new Error('network down'));
            service.connect();

            capturedSocket!.simulateClose(4002);
            await vi.advanceTimersByTimeAsync(4999);
            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(1);

            await vi.advanceTimersByTimeAsync(1);
            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(2);
            expect(callCount).toBe(1);
        });
        it("should reconnect with the new token when a retry of the refresh succeeds after a 4002 close", async () => {
            fakeTokenProvider.refresh
                .mockRejectedValueOnce(new Error('network down'))
                .mockImplementationOnce(async () => { fakeTokenProvider.getToken.mockReturnValue('retried-jwt'); });
            service.connect();

            capturedSocket!.simulateClose(4002);
            await vi.advanceTimersByTimeAsync(5000);
            await vi.advanceTimersByTimeAsync(1000);

            expect(callCount).toBe(2);
            capturedSocket!.simulateOpen();
            expect(JSON.parse(capturedSocket!.sentMessage!).token).toBe('retried-jwt');
            expect(fakeErrorNavigator.goToError).not.toHaveBeenCalled();
        });
        it("should reconnect with the new token when the third attempt of the refresh succeeds after a 4002 close", async () => {
            fakeTokenProvider.refresh
                .mockRejectedValueOnce(new Error('network down'))
                .mockRejectedValueOnce(new Error('network down'))
                .mockImplementationOnce(async () => { fakeTokenProvider.getToken.mockReturnValue('third-jwt'); });
            service.connect();

            capturedSocket!.simulateClose(4002);
            await vi.advanceTimersByTimeAsync(10000);
            await vi.advanceTimersByTimeAsync(1000);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(3);
            expect(callCount).toBe(2);
            capturedSocket!.simulateOpen();
            expect(JSON.parse(capturedSocket!.sentMessage!).token).toBe('third-jwt');
            expect(fakeErrorNavigator.goToError).not.toHaveBeenCalled();
        });
        it("should stop and go to the connection-lost error page when the refresh failed three times after a 4002 close", async () => {
            fakeTokenProvider.refresh.mockRejectedValue(new Error('network down'));
            service.connect();

            capturedSocket!.simulateClose(4002);
            // Le 3e échec est à 10 s : l'arrêt n'attend pas une 3e pause de 5 s.
            await vi.advanceTimersByTimeAsync(10000);
            expect(fakeErrorNavigator.goToError).toHaveBeenCalledTimes(1);

            await vi.advanceTimersByTimeAsync(50000);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(3);
            expect(callCount).toBe(1);
            expect(fakeErrorNavigator.goToError.mock.calls).toEqual([['connection-lost']]);
            expect(service.isReconnecting()).toBe(false);
        });
        it("should refresh the token once and reconnect once when the hub announces the expiry then closes with 4002", async () => {
            service.connect();

            capturedSocket!.simulateMessage('{"type":"token_expired"}');
            capturedSocket!.simulateClose(4002);
            await vi.advanceTimersByTimeAsync(1000);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(1);
            expect(callCount).toBe(2);
        });
        it("should retry the token refresh after 5 seconds when it fails after the expiry announcement", async () => {
            fakeTokenProvider.refresh.mockRejectedValue(new Error('network down'));
            service.connect();

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(4999);
            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(1);

            await vi.advanceTimersByTimeAsync(1);
            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(2);
        });
        it("should send the refreshed token to the hub when a retry of the token refresh succeeds", async () => {
            fakeTokenProvider.refresh
                .mockRejectedValueOnce(new Error('network down'))
                .mockImplementationOnce(async () => { fakeTokenProvider.getToken.mockReturnValue('retried-jwt'); });
            service.connect();
            capturedSocket!.simulateOpen();

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(5000);

            expect(JSON.parse(capturedSocket!.sentMessage!)).toEqual({ type: 'auth_refresh', token: 'retried-jwt' });
        });
        it("should give up the token refresh after three failed attempts", async () => {
            fakeTokenProvider.refresh.mockRejectedValue(new Error('network down'));
            service.connect();

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(60000);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(3);
        });
        it("should close the connection and reconnect once the token refresh has failed three times", async () => {
            fakeTokenProvider.refresh.mockRejectedValue(new Error('network down'));
            service.connect();
            const firstSocket = capturedSocket!;

            firstSocket.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(9999);
            expect(firstSocket.closeCalls).toBe(0);

            await vi.advanceTimersByTimeAsync(1);
            expect(firstSocket.closeCalls).toBe(1);
            expect(callCount).toBe(1);

            await vi.advanceTimersByTimeAsync(1000);
            expect(callCount).toBe(2);
        });
        it("should ignore a second expiry announcement while the first token refresh is still running", async () => {
            let resolveRefresh!: () => void;
            fakeTokenProvider.refresh.mockImplementation(() => new Promise<void>((resolve) => { resolveRefresh = resolve; }));
            service.connect();
            capturedSocket!.simulateOpen();

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            resolveRefresh();
            await vi.advanceTimersByTimeAsync(0);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(1);
            expect(capturedSocket!.sent.filter((m) => JSON.parse(m).type === 'auth_refresh')).toHaveLength(1);
        });
        it("should ignore a second expiry announcement while a retry of the token refresh is waiting", async () => {
            fakeTokenProvider.refresh
                .mockRejectedValueOnce(new Error('network down'))
                .mockResolvedValue(undefined);
            service.connect();
            capturedSocket!.simulateOpen();

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(2000);
            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(10000);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(2);
            expect(capturedSocket!.sent.filter((m) => JSON.parse(m).type === 'auth_refresh')).toHaveLength(1);
        });
        it("should refresh again when the hub announces the expiry once the previous refresh has succeeded", async () => {
            service.connect();
            capturedSocket!.simulateOpen();

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(0);
            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(0);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(2);
            expect(capturedSocket!.sent.filter((m) => JSON.parse(m).type === 'auth_refresh')).toHaveLength(2);
        });
        it("should refresh on the next connection when the previous one gave up after three failed attempts", async () => {
            fakeTokenProvider.refresh.mockRejectedValue(new Error('network down'));
            service.connect();

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(11000);
            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(3);
            expect(callCount).toBe(2);
            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(0);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(4);
        });
        it("should refresh on the next connection when the previous one closed while its refresh was running", async () => {
            fakeTokenProvider.refresh.mockImplementationOnce(() => new Promise<void>(() => { }));
            service.connect();
            const firstSocket = capturedSocket!;

            firstSocket.simulateMessage('{"type":"token_expiring_soon"}');
            firstSocket.simulateClose(1006);
            await vi.advanceTimersByTimeAsync(1000);
            expect(callCount).toBe(2);
            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(0);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(2);
        });
        it("should stop retrying the token refresh once the connection has closed", async () => {
            fakeTokenProvider.refresh.mockRejectedValue(new Error('network down'));
            service.connect();

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(1000);
            capturedSocket!.simulateClose(1006);
            await vi.advanceTimersByTimeAsync(60000);

            expect(fakeTokenProvider.refresh).toHaveBeenCalledTimes(1);
        });
        it("should not send the refreshed token when the connection closed while the refresh was running", async () => {
            let resolveRefresh!: () => void;
            fakeTokenProvider.refresh.mockImplementation(() => new Promise<void>((resolve) => { resolveRefresh = resolve; }));
            service.connect();
            const firstSocket = capturedSocket!;
            firstSocket.simulateOpen();

            firstSocket.simulateMessage('{"type":"token_expiring_soon"}');
            firstSocket.simulateClose(1006);
            resolveRefresh();
            await vi.advanceTimersByTimeAsync(0);

            expect(JSON.parse(firstSocket.sentMessage!).type).toBe('auth');
        });
        it("should not close a connection that has already closed when the last refresh attempt fails", async () => {
            let rejectRefresh!: (reason: Error) => void;
            fakeTokenProvider.refresh
                .mockRejectedValueOnce(new Error('network down'))
                .mockRejectedValueOnce(new Error('network down'))
                .mockImplementationOnce(() => new Promise<void>((_, reject) => { rejectRefresh = reject; }));
            service.connect();
            const firstSocket = capturedSocket!;

            firstSocket.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(10000);
            firstSocket.simulateClose(1006);
            rejectRefresh(new Error('network down'));
            await vi.advanceTimersByTimeAsync(0);

            expect(firstSocket.closeCalls).toBe(0);
        });
        it("should navigate to the error page without reconnecting when the server closes with 4004", () => {
            service.connect();
            capturedSocket!.simulateClose(4004);

            vi.advanceTimersByTime(30000);

            expect(callCount).toBe(1);
            expect(fakeErrorNavigator.goToError).toHaveBeenCalledWith('session-replaced');
        });
        it("should not close the socket when the server closes with 4004", () => {
            service.connect();
            capturedSocket!.simulateClose(4004);

            vi.advanceTimersByTime(30000);

            expect(capturedSocket!.closeCalls).toBe(0);
        });
        it("should not ask for a new token when the server closes with 4004", async () => {
            service.connect();
            capturedSocket!.simulateClose(4004);

            await vi.advanceTimersByTimeAsync(30000);

            expect(fakeTokenProvider.refresh).not.toHaveBeenCalled();
        });
        it("should report 4004 as a replaced session only, once", () => {
            service.connect();
            capturedSocket!.simulateClose(4004);

            vi.advanceTimersByTime(60000);

            expect(fakeErrorNavigator.goToError.mock.calls).toEqual([['session-replaced']]);
        });
        it("should not navigate to the error page when the server closes with 4002", async () => {
            service.connect();
            capturedSocket!.simulateClose(4002);

            await vi.advanceTimersByTimeAsync(60000);

            expect(fakeErrorNavigator.goToError).not.toHaveBeenCalled();
            expect(callCount).toBe(2);
        });
        describe("when the hub rejects the token with 4001", () => {
            it("should navigate to the error page without reconnecting, however long it waits", () => {
                service.connect();
                capturedSocket!.simulateClose(4001);

                vi.advanceTimersByTime(60000);

                expect(callCount).toBe(1);
                expect(fakeErrorNavigator.goToError).toHaveBeenCalledTimes(1);
                expect(fakeErrorNavigator.goToError).toHaveBeenCalledWith('invalid-token');
            });
            it("should navigate and not reconnect either when 4001 follows an auth_success", () => {
                service.connect();
                capturedSocket!.simulateMessage('{"type":"auth_success"}');
                capturedSocket!.simulateClose(4001);

                vi.advanceTimersByTime(60000);

                expect(callCount).toBe(1);
                expect(fakeErrorNavigator.goToError).toHaveBeenCalledTimes(1);
                expect(fakeErrorNavigator.goToError).toHaveBeenCalledWith('invalid-token');
            });
            it("should not close the socket itself", () => {
                service.connect();
                capturedSocket!.simulateClose(4001);

                vi.advanceTimersByTime(60000);

                expect(capturedSocket!.closeCalls).toBe(0);
            });
            it("should not ask for a new token", async () => {
                service.connect();
                capturedSocket!.simulateClose(4001);

                await vi.advanceTimersByTimeAsync(60000);

                expect(fakeTokenProvider.refresh).not.toHaveBeenCalled();
            });
        });
    });

    describe("connection state", () => {
        beforeEach(() => vi.useFakeTimers());
        afterEach(() => vi.useRealTimers());
        it("should be neither connected, reconnecting nor disconnected before the socket is opened", () => {
            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(false);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should be reconnecting as soon as the socket is opened for the very first time", () => {
            service.connect();

            expect(service.isReconnecting()).toBe(true);
        });
        it("should not be connected when the socket is open but auth_success is not received yet", () => {
            service.connect();
            capturedSocket!.simulateOpen();

            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(true);
        });
        it("should not be connected on a message other than auth_success", () => {
            service.connect();
            capturedSocket!.simulateOpen();
            capturedSocket!.simulateMessage('{"type":"auth_error"}');
            capturedSocket!.simulateMessage('{"type":"game_state_sync"}');
            capturedSocket!.simulateMessage('not json');

            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(true);
        });
        it("should be connected and no longer reconnecting once auth_success is received", () => {
            service.connect();
            capturedSocket!.simulateOpen();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');

            expect(service.isConnected()).toBe(true);
            expect(service.isReconnecting()).toBe(false);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should no longer be connected, but reconnecting, as soon as the socket closes", () => {
            service.connect();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');
            capturedSocket!.simulateClose(1006);

            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(true);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should stay reconnecting during the backoff wait and until auth_success of the next socket", () => {
            service.connect();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');
            capturedSocket!.simulateClose(1006);

            vi.advanceTimersByTime(999);
            expect(callCount).toBe(1);
            expect(service.isReconnecting()).toBe(true);

            vi.advanceTimersByTime(1);
            expect(callCount).toBe(2);
            capturedSocket!.simulateOpen();
            expect(service.isReconnecting()).toBe(true);
            expect(service.isConnected()).toBe(false);

            capturedSocket!.simulateMessage('{"type":"auth_success"}');
            expect(service.isConnected()).toBe(true);
            expect(service.isReconnecting()).toBe(false);
        });
        it("should stay reconnecting when the connection is lost before any auth_success, however long the retries last", () => {
            service.connect();
            for (let i = 0; i < 4; i++) {
                capturedSocket!.simulateClose(1006);
                expect(service.isReconnecting()).toBe(true);
                vi.advanceTimersByTime(Math.pow(2, i) * 1000);
                expect(service.isReconnecting()).toBe(true);
            }

            expect(service.isConnected()).toBe(false);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should be none of the three states when the hub closes with 4004", () => {
            service.connect();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');
            capturedSocket!.simulateClose(4004);
            vi.advanceTimersByTime(120000);

            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(false);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should be none of the three states when the hub closes with 4004 before auth_success", () => {
            service.connect();
            capturedSocket!.simulateClose(4004);

            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(false);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should be none of the three states when the hub closes with 4001", () => {
            service.connect();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');
            capturedSocket!.simulateClose(4001);
            vi.advanceTimersByTime(120000);

            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(false);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should be none of the three states when the hub closes with 4001 before auth_success", () => {
            service.connect();
            capturedSocket!.simulateClose(4001);

            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(false);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should stay connected and not reconnecting while the token is renewed", async () => {
            service.connect();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(0);

            expect(JSON.parse(capturedSocket!.sentMessage!).type).toBe('auth_refresh');
            expect(service.isConnected()).toBe(true);
            expect(service.isReconnecting()).toBe(false);

            capturedSocket!.simulateMessage('{"type":"auth_success"}');

            expect(service.isConnected()).toBe(true);
            expect(service.isReconnecting()).toBe(false);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should stay connected while the token renewal is retried, then go through the reconnection when it gives up", async () => {
            fakeTokenProvider.refresh.mockImplementation(() => Promise.reject(new Error('network down')));
            service.connect();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');

            capturedSocket!.simulateMessage('{"type":"token_expiring_soon"}');
            await vi.advanceTimersByTimeAsync(9999);

            expect(service.isConnected()).toBe(true);
            expect(service.isReconnecting()).toBe(false);

            await vi.advanceTimersByTimeAsync(1);

            expect(capturedSocket!.closeCalls).toBe(1);
            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(true);
            expect(service.isDisconnected()).toBe(false);
        });
        it("should be reconnecting, not connected, while the token is renewed after a 4002 close", async () => {
            let resolveRefresh!: () => void;
            fakeTokenProvider.refresh.mockImplementationOnce(() => new Promise<void>((resolve) => { resolveRefresh = resolve; }));
            service.connect();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');

            capturedSocket!.simulateClose(4002);

            expect(service.isConnected()).toBe(false);
            expect(service.isReconnecting()).toBe(true);

            resolveRefresh();
            await vi.advanceTimersByTimeAsync(0);

            expect(service.isReconnecting()).toBe(true);
        });
        it("should never be in two states at once along a connection, a loss and a recovery", () => {
            const exclusive = (): void => {
                const raised = [service.isConnected(), service.isReconnecting(), service.isDisconnected()].filter(Boolean);
                expect(raised.length).toBeLessThanOrEqual(1);
            };
            exclusive();
            service.connect();
            exclusive();
            capturedSocket!.simulateOpen();
            exclusive();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');
            exclusive();
            capturedSocket!.simulateClose(1006);
            exclusive();
            vi.advanceTimersByTime(1000);
            exclusive();
            capturedSocket!.simulateMessage('{"type":"auth_success"}');
            exclusive();
            capturedSocket!.simulateClose(4004);
            exclusive();
        });
        it("should expose the three states as read-only signals", () => {
            for (const state of [service.isConnected, service.isReconnecting, service.isDisconnected]) {
                expect('set' in state).toBe(false);
            }
        });
        describe("when opening the socket throws", () => {
            let failNextOpenings: boolean;
            let failingService: WebSocketService;
            const sockets: ClosingFakeSocket[] = [];
            beforeEach(() => {
                failNextOpenings = true;
                sockets.length = 0;
                const ctor = class extends ClosingFakeSocket {
                    constructor(url: string) {
                        if (failNextOpenings) throw new TypeError('invalid url');
                        super(url);
                        sockets.push(this);
                    }
                };
                failingService = new WebSocketService(ctor, 'not a url', fakeTokenProvider, fakeErrorNavigator);
            });
            it("should be disconnected, and neither connected nor reconnecting, when the first opening throws", () => {
                failingService.connect();

                expect(failingService.isDisconnected()).toBe(true);
                expect(failingService.isConnected()).toBe(false);
                expect(failingService.isReconnecting()).toBe(false);
            });
            it("should be disconnected, and neither connected nor reconnecting, when the reconnection throws", () => {
                failNextOpenings = false;
                failingService.connect();
                sockets[0].simulateMessage('{"type":"auth_success"}');
                failNextOpenings = true;
                sockets[0].simulateClose(1006);
                expect(failingService.isReconnecting()).toBe(true);
                expect(failingService.isDisconnected()).toBe(false);

                vi.advanceTimersByTime(1000);

                expect(failingService.isDisconnected()).toBe(true);
                expect(failingService.isConnected()).toBe(false);
                expect(failingService.isReconnecting()).toBe(false);
            });
            it("should stay disconnected, whatever happens afterwards", () => {
                failNextOpenings = false;
                failingService.connect();
                failNextOpenings = true;
                sockets[0].simulateClose(1006);
                vi.advanceTimersByTime(1000);

                vi.advanceTimersByTime(120000);

                expect(failingService.isDisconnected()).toBe(true);
                expect(failingService.isConnected()).toBe(false);
                expect(failingService.isReconnecting()).toBe(false);
            });
        });
    });
});
