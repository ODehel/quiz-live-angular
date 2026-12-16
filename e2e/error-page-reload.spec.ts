import { expect, test } from '@playwright/test';
import { SecondAdmin } from './second-admin';

// Le rechargement de `/error` sans erreur posée contre le vrai hub (US-ANG-001 CA-34, CA-21). Une erreur n'est pas conservée
// d'un chargement à l'autre : F5 sur la page d'erreur, ou une URL `/error` saisie à la main, ouvre une session prête sans erreur
// posée ; l'application redirige alors vers `/` puis `/dashboard` au lieu de rendre une page vide. Aucune partie n'est créée.
test.describe('opening /error without any error posed, with a ready session', () => {
    test('reloading the session-replaced page with F5 leads to a live dashboard', async ({ page }) => {
        let second: SecondAdmin | undefined;
        try {
            await test.step('the second administrator evicts the page, which shows the session-replaced error', async () => {
                await page.goto('/dashboard');
                await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
                second = await SecondAdmin.connect();
                await expect(page).toHaveURL(/\/error$/);
                await expect(page.getByTestId('error-screen')).toHaveAttribute('data-variant', 'session-replaced');
            });

            await test.step('US-ANG-001 CA-34: F5 on /error redirects to the dashboard instead of an empty page', async () => {
                await page.reload();
                await expect(page).toHaveURL(/\/dashboard$/);
                await expect(page.getByTestId('error-screen')).toHaveCount(0);
            });

            await test.step('US-ANG-001 CA-21: the dashboard is live, the reloaded session took the hub back', async () => {
                await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
                // US-009 CA-17 : la nouvelle connexion du compte évince à son tour le second client.
                await expect.poll(() => second?.closedWith()).toBe(4004);
            });
        } finally {
            second?.close();
        }
    });

    test('typing /error by hand leads to the dashboard', async ({ page }) => {
        await test.step('US-ANG-001 CA-34: /error opened with no error posed redirects to the dashboard', async () => {
            await page.goto('/error');
            await expect(page).toHaveURL(/\/dashboard$/);
            await expect(page.getByTestId('error-screen')).toHaveCount(0);
        });

        await test.step('US-ANG-001 CA-21: the dashboard is live', async () => {
            await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
        });
    });
});
