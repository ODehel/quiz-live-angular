import { expect, test } from '@playwright/test';
import { HUB_WS_URL } from './hub';
import { SecondAdmin } from './second-admin';

// L'éviction du premier administrateur par un second contre le vrai hub (US-ANG-001 CA-26, US-009 CA-17). Le second client
// ouvre une session administrateur comme le ferait un second onglet : le hub ferme la socket de la page en 4004. Le test ne
// proxifie rien : c'est le vrai hub qui évince. Aucune partie n'est créée.
// Chaque étape cite les critères d'acceptation qu'elle prouve (US-ANG-* : l'application ; US-009 : le hub).
test('shows the session-replaced page when a second administrator takes over, then reloads into a live session', async ({ page }) => {
    // L'horloge de la page est avancée à la main plus bas : si elle tentait une reprise, son délai serait écoulé sans attente.
    await page.clock.install();
    const sockets: string[] = [];
    // Seules les sockets vers le hub comptent (le serveur de développement ouvre la sienne pour son rechargement à chaud).
    page.on('websocket', socket => {
        if (socket.url() === HUB_WS_URL) sockets.push(socket.url());
    });
    // Les demandes de jeton de la page (POST /api/v1/token) : aucune ne doit suivre l'éviction.
    let tokenRequests = 0;
    page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/token') tokenRequests++;
    });
    let tokenRequestsBeforeEviction = 0;
    let second: SecondAdmin | undefined;

    try {
        await test.step('the application is connected to the hub as the administrator', async () => {
            await page.goto('/dashboard');
            await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
            expect(sockets).toHaveLength(1);
        });

        await test.step('US-009 CA-17: a second administrator authenticates and the hub accepts it', async () => {
            tokenRequestsBeforeEviction = tokenRequests;
            second = await SecondAdmin.connect();
            expect(second.closedWith()).toBeUndefined();
        });

        await test.step('US-ANG-001 CA-26: the page of the first administrator shows the session-replaced error', async () => {
            await expect(page).toHaveURL(/\/error$/);
            await expect(page.getByTestId('error-screen')).toHaveAttribute('data-variant', 'session-replaced');
            await expect(page.getByTestId('message')).toHaveText(
                'Votre session a été ouverte dans un autre onglet. Fermez celui-ci ou rechargez la page pour reprendre la main.');
            await expect(page.getByTestId('home-button')).toHaveText('Recharger la page');
        });

        await test.step('US-ANG-001 CA-26: the page does not try to reconnect nor ask for a new token, so the second administrator keeps its session', async () => {
            await page.clock.fastForward('01:00');
            // Un aller-retour avec la page : les événements de socket qu'une reprise aurait ouverts sont arrivés avant sa réponse.
            await page.evaluate(() => undefined);
            expect(sockets).toHaveLength(1);
            expect(tokenRequests).toBe(tokenRequestsBeforeEviction);
            expect(second?.closedWith()).toBeUndefined();
        });

        await test.step('US-ANG-001 CA-26: "Recharger la page" opens a new session that takes the hub back, in turn', async () => {
            await page.getByTestId('home-button').click();
            await expect(page).toHaveURL(/\/dashboard$/);
            await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
            expect(sockets).toHaveLength(2);
            // US-009 CA-17 : la nouvelle connexion du compte évince à son tour le second client.
            await expect.poll(() => second?.closedWith()).toBe(4004);
        });
    } finally {
        second?.close();
    }
});
