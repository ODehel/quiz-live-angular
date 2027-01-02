import { expect, test, WebSocketRoute } from '@playwright/test';
import { APP_WS_URL } from './hub';

// La session perdue contre le vrai hub (US-ANG-001 CA-37, US-ANG-010 CA-8) : le bouton de la page d'erreur recharge l'application,
// qui redemande un jeton et rouvre la socket. Le hub n'est pas arrêté : seule la demande de jeton est refusée, par la page.
// Aucune partie n'est créée.
const TOKEN_URL = '**/api/v1/token';

test('reloads into a live session from the error page when the token request failed at startup', async ({ page }) => {
    await page.route(TOKEN_URL, route => route.fulfill({ status: 503 }));
    await page.goto('/dashboard');
    await expect(page.getByTestId('error-screen')).toHaveAttribute('data-variant', 'connection-lost');
    await expect(page.getByTestId('home-button')).toHaveText('Recharger la page');

    await page.unroute(TOKEN_URL);
    await page.getByTestId('home-button').click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
});

test('reloads into a live session from the error page when the token could not be renewed after a 4002', async ({ page }) => {
    const sockets: WebSocketRoute[] = [];
    await page.routeWebSocket(APP_WS_URL, socket => {
        sockets.push(socket);
        socket.connectToServer();
    });

    await test.step('the application is connected to the hub', async () => {
        await page.goto('/dashboard');
        await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
    });

    await test.step('US-ANG-010 CA-8: three failed renewals, 5 s apart, lead to the error page', async () => {
        await page.route(TOKEN_URL, route => route.fulfill({ status: 503 }));
        await sockets[0].close({ code: 4002, reason: 'Token expired.' });
        await expect(page.getByTestId('error-screen')).toHaveAttribute('data-variant', 'connection-lost', { timeout: 20_000 });
    });

    await test.step('US-ANG-001 CA-37: the button opens a new session, connected to the hub', async () => {
        await page.unroute(TOKEN_URL);
        await page.getByTestId('home-button').click();
        await expect(page).toHaveURL(/\/dashboard$/);
        await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
        expect(sockets).toHaveLength(2);
    });
});
