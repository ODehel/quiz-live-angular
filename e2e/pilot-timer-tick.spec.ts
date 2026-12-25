import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// Le chrono du pilotage se recale sur le `timer_tick` du vrai hub (US-ANG-008 CA-11). L'horloge de la page est arrêtée une fois
// les choix montrés : le chrono local ne peut plus avancer seul, la seule seconde qui puisse changer son affichage est celle du hub.
// Le premier tick part 5 s après les choix (hub US-011 CA-11) : sur 20 s, le hub dit 15.
const TICK_AFTER_SECONDS = 5;

test('shows the time left that the hub sends in its tick', async ({ page }) => {
    await page.clock.install();
    const game = await createShortGame();
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby with two buzzers', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
        });

        await test.step('US-ANG-008 CA-11: the choices are shown, the clock of the page stops', async () => {
            await page.getByTestId('trigger-title').click();
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100));
        });

        await test.step('US-ANG-008 CA-11: the first tick of the hub sets the time left, which the page could not count itself', async () => {
            // Une page à l'horloge arrêtée ne se redessine pas seule : le test la fait avancer de quelques millisecondes (bien moins
            // qu'une seconde, le chrono local ne compte rien) une fois le tick passé.
            await page.waitForTimeout((TICK_AFTER_SECONDS + 1) * 1000);
            await page.clock.runFor(20);
            await expect(page.getByTestId('chrono')).toHaveText(`${game.mcq.timeLimit - TICK_AFTER_SECONDS}s`);
        });

        await test.step('the game is abandoned, which frees the hub', async () => {
            await page.clock.resume();
            await page.getByTestId('abandon-game').click();
            await page.getByTestId('confirm').click();
            await expect(page.getByTestId('toast-message')).toHaveText('Partie annulée');
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
