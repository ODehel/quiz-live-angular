import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame, gameStatus } from './hub';
import { connectInSeatOrder } from './lobby';

// Le renommage bloqué pendant le démarrage, contre le vrai hub (US-ANG-007 CA-40) : la requête de démarrage est retenue dans la
// page, le temps de lire les crayons, puis refusée à la place du hub, qui ne la voit jamais : la partie reste en attente.
test('disables the pencils of the lobby while the game is starting', async ({ page }) => {
    const game = await createShortGame();
    const buzzers: FakeBuzzer[] = [];
    let refuseStart = (): void => {};
    const refused = new Promise<void>(release => refuseStart = release);
    await page.route('**/api/v1/games/*/start', async route => {
        await refused;
        await route.fulfill({ status: 503 });
    });
    const pencils = page.getByTestId('rename-participant');

    try {
        await page.goto('/games');
        await page.getByTestId('game-row').filter({ hasText: game.quizName }).getByTestId('game-view').click();
        buzzers.push(...await connectInSeatOrder(page, game, ['01', '02']));
        for (const pencil of await pencils.all()) {
            await expect(pencil).toBeEnabled();
        }

        await page.getByTestId('start-game').click();

        await expect(pencils).toHaveCount(game.participants.length);
        for (const pencil of await pencils.all()) {
            await expect(pencil).toBeDisabled();
            await expect(pencil).toHaveCSS('cursor', 'not-allowed');
        }
        // Sans effet au survol : le fond reste transparent.
        await pencils.first().hover({ force: true });
        // La transition de la feuille finie, sinon le fond est encore transparent à la première lecture.
        await pencils.first().evaluate(pencil => Promise.all(pencil.getAnimations().map(animation => animation.finished)));
        await expect(pencils.first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

        refuseStart();

        for (const pencil of await pencils.all()) {
            await expect(pencil).toBeEnabled();
        }
        await expect.poll(() => gameStatus(game.id)).toBe('PENDING');
    } finally {
        refuseStart();
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
