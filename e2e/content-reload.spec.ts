import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// Une page de contenu ou le lobby ouverts par l'adresse (ou par un F5) en pleine partie, contre le vrai hub (US-ANG-002 CA-22, US-ANG-007 CA-2,
// décision #356) : la page repart d'un état vide, la garde attend le premier `game_state_sync`, qui dit la partie en cours, et mène au pilotage.
test('leads to the pilot screen when a content page or the lobby is loaded during a game', async ({ page }) => {
    const game = await createShortGame();
    let buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started', async () => {
            buzzers = await startGameWithBuzzers(page, game, ['01', '02']);
        });

        for (const path of ['/content/quizzes', '/content/themes', '/pilot/lobby']) {
            await test.step(`${path} leads to the pilot screen`, async () => {
                await page.goto(path);
                await expect(page).toHaveURL(/\/pilot\/play$/);
                await expect(page.getByTestId('trigger-title')).toBeVisible();
            });
        }
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id).catch((error: unknown) => console.error('Cleanup of the content reload scenario failed:', error));
    }
});

test('opens a content page after a reload when no game is in progress', async ({ page }) => {
    await page.goto('/content/themes');
    await expect(page.getByTestId('themes-title')).toBeVisible();

    await page.reload();

    await expect(page.getByTestId('themes-title')).toBeVisible();
    await expect(page).toHaveURL(/\/content\/themes$/);
});
