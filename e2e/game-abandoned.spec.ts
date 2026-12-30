import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// Une partie démarrée supprimée par un autre client que l'application (hub US-010 CA-70) : le hub l'annonce à l'admin et aux
// buzzers (`game_abandoned`), le pilotage le dit et rentre au dashboard (US-ANG-008 CA-88).
test('tells the maître de jeu that the game he pilots was abandoned elsewhere', async ({ page }) => {
    const game = await createShortGame();
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby, a question is open', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
            await page.getByTestId('trigger-title').click();
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
        });

        await test.step('US-ANG-008 CA-88: another client deletes the game, the buzzers and the page hear of it', async () => {
            await deleteGame(game.id);

            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('game_abandoned')));
            await expect(page.getByTestId('toast-message')).toHaveText('La partie a été abandonnée');
            await expect(page).toHaveURL(/\/dashboard$/);
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});

// L'abandon lancé par l'application : le hub l'annonce aussi à son admin, qui ne dit rien de plus que « Partie annulée ».
test('says only that the game is cancelled when the maître de jeu abandons it himself', async ({ page }) => {
    const game = await createShortGame();
    const buzzers: FakeBuzzer[] = [];

    try {
        buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
        await page.getByTestId('trigger-title').click();
        await page.getByTestId('show-choices').click();
        await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));

        await page.getByTestId('abandon-game').click();
        await page.getByTestId('confirm').click();

        await Promise.all(buzzers.map(buzzer => buzzer.waitFor('game_abandoned')));
        await expect(page).toHaveURL(/\/dashboard$/);
        await expect(page.getByTestId('toast-message')).toHaveText('Partie annulée');
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
