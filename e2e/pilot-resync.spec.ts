import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { HubSocketProxy } from './hub-socket';
import { startGameWithBuzzers } from './lobby';

// L'écran du maître en retard sur le hub après une coupure (US-ANG-010 CA-15, CA-16, décision #338), contre le vrai hub : la MCQ
// est corrigée, mais la réponse du hub (`question_result_summary`) se perd avec la coupure. L'écran reste sur la question ouverte ;
// à la reconnexion le hub redit le statut de la partie et la correction (`game_state_sync`, décision #350) et l'écran avance.
test('catches up with the hub when the connection comes back after a correction it did not receive', async ({ page }) => {
    const proxy = await HubSocketProxy.install(page);
    const game = await createShortGame();
    let buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the MCQ is open, both buzzers have voted', async () => {
            buzzers = await startGameWithBuzzers(page, game, ['01', '02']);
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            buzzers[0].answer(game.mcq.correctLetter);
            buzzers[1].answer(game.mcq.wrongLetter);
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('answer_received')));
            await expect(page.getByTestId('correct')).toBeEnabled();
        });

        await test.step('the hub corrects the question, its answer does not reach the screen, then the connection is cut', async () => {
            proxy.dropNextFromHub('question_result_summary');
            await page.getByTestId('correct').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_result')));
            await proxy.cutConnection();
        });

        await test.step('US-ANG-010 CA-16: back, the hub tells the status again, the screen offers the next question', async () => {
            await expect(page.getByTestId('next-question')).toBeVisible();
            await expect(page.getByTestId('correct')).toHaveCount(0);
        });

        await test.step('decision #350: the correction that was lost with the cut is shown, with its ranking', async () => {
            await expect(page.locator('[data-testid="choice"][data-state="correct"]')).toBeVisible();
            await expect(page.getByTestId('stats-line')).toContainText('1 / 2 justes');
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id).catch((error: unknown) => console.error('Cleanup of the resync scenario failed:', error));
    }
});
