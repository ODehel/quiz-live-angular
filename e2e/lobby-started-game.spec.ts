import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame, gameStatus } from './hub';
import { HubSocketProxy } from './hub-socket';
import { connectInSeatOrder } from './lobby';

// Le lobby en retard sur le hub (US-ANG-007 CA-24, décision #351), contre le vrai hub : le hub démarre la partie, mais sa réponse se perd avec
// le réseau. À la reconnexion, son `game_state_sync` dit la partie ouverte : le pilotage s'ouvre seul et la partie se joue.
test('opens the pilot screen from the lobby when the hub reports the game as started', async ({ page }) => {
    const proxy = await HubSocketProxy.install(page);
    const game = await createShortGame();
    let buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the lobby is open, both buzzers are seated', async () => {
            await page.goto('/games');
            await page.getByTestId('game-row').filter({ hasText: game.quizName }).getByTestId('game-view').click();
            await expect(page).toHaveURL(/\/pilot\/lobby$/);
            buzzers = await connectInSeatOrder(page, game, ['01', '02']);
        });

        await test.step('US-ANG-007 CA-18: the hub starts the game, its answer is lost: the lobby stays, with the error', async () => {
            await page.route('**/api/v1/games/*/start', async route => {
                await route.fetch();
                await route.abort();
            });
            await page.getByTestId('start-game').click();
            await expect(page.getByText('Impossible de démarrer la partie')).toBeVisible();
            expect(await gameStatus(game.id)).toBe('OPEN');
            await expect(page).toHaveURL(/\/pilot\/lobby$/);
        });

        await test.step('US-ANG-007 CA-24: back on the network, the hub says the game is open, the pilot screen opens by itself', async () => {
            await proxy.cutConnection();
            await expect(page).toHaveURL(/\/pilot\/play$/);
        });

        await test.step('US-ANG-008 CA-6, CA-83: nothing was played yet, the first question reaches the buzzers', async () => {
            await expect(page.getByTestId('ranking-meta')).toHaveText('avant la première question');
            await page.getByTestId('trigger-title').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_title')));
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id).catch((error: unknown) => console.error('Cleanup of the started lobby scenario failed:', error));
    }
});
