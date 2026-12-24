import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { HubSocketProxy } from './hub-socket';
import { startGameWithBuzzers } from './lobby';

// Une partie que le hub met en erreur (US-ANG-010 CA-24 à CA-26, hub US-011 CA-36). Le vrai hub ne sait pas échouer à sauvegarder
// sur commande : le test proxifie la WebSocket de la page et lui remet le message `error` `INTERNAL_ERROR` que le hub envoie à
// l'admin après trois échecs, au milieu d'une question ouverte. Le reste (lobby, démarrage, titre de la question) est le vrai hub.
test('blocks the pilot page with a banner when the hub puts the game in error, and goes back to the dashboard', async ({ page }) => {
    const proxy = await HubSocketProxy.install(page);
    const game = await createShortGame();
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby and its first question is open', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            await expect(page.getByTestId('game-in-error')).toHaveCount(0);
        });

        await test.step('US-ANG-010 CA-24: the hub tells the admin that the game is in error, a banner blocks the page', async () => {
            proxy.sendToPage({ type: 'error', code: 'INTERNAL_ERROR', message: 'The game is in error: its state could not be saved.' });
            await expect(page.getByTestId('game-in-error')).toContainText('La partie est en erreur serveur — le jeu a été interrompu');
            await expect(page.getByTestId('toast-message')).toHaveCount(0);
        });

        await test.step('US-ANG-010 CA-26: nothing of the piloting can be reached, the only way out is the dashboard', async () => {
            // Le clic d'un utilisateur sur « Abandonner la partie » tombe sur le bandeau, pas sur le bouton.
            const abandon = page.getByTestId('abandon-game');
            await expect(abandon).toBeVisible();
            const box = await abandon.boundingBox();
            const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid'), { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 });
            expect(hit).toBe('game-in-error');
            await expect(page.getByTestId('game-in-error').getByRole('button')).toHaveText(['Retour au tableau de bord']);
        });

        await test.step('the banner leads back to a dashboard that no longer offers to resume the piloting', async () => {
            await page.getByTestId('game-in-error-back').click();
            await expect(page).toHaveURL(/\/dashboard$/);
            await expect(page.getByTestId('dashboard')).toBeVisible();
            await expect(page.getByTestId('active-game-banner')).toHaveCount(0);
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
