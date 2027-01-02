import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// La mise en page du dashboard pendant une partie, contre le vrai hub, à 1440 × 900 (`quiz-buzzer-dashboard.html`, variante 2, décision #354) :
// ce que jsdom ne voit pas (colonnes, bords) et ce que le hub fournit (nombre de joueurs, statut, buzzers).
test('lays the dashboard out like the mockup while a game is played', async ({ page }) => {
    const game = await createShortGame();
    const buzzers: FakeBuzzer[] = [];
    const boxOf = async (testId: string) => (await page.getByTestId(testId).boundingBox())!;

    try {
        await test.step('a game is started with two buzzers, then the dashboard is opened', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
            await page.getByTestId('nav-dashboard').click();
            await expect(page.getByTestId('active-game-banner')).toBeVisible();
        });

        await test.step('US-ANG-002 CA-12: the card counts and lists the two buzzers', async () => {
            await expect(page.getByTestId('buzzers-count')).toHaveText('2 / 10');
            await expect(page.getByTestId('buzzer-name')).toHaveText(['quiz_buzzer_01', 'quiz_buzzer_02']);
        });

        await test.step('US-ANG-002 CA-13: the started game is highlighted, with its number of players', async () => {
            const row = page.getByTestId('latest-game').filter({ hasText: game.quizName });
            await expect(row).toHaveClass(/active/);
            await expect(row.getByTestId('latest-game-players')).toHaveText(`${game.participants.length} joueurs`);
        });

        await test.step('the two cards share a row, two thirds and one third, and every block ends at the edge of the header', async () => {
            const games = (await page.locator('app-latest-games').boundingBox())!;
            const card = await boxOf('buzzers-card');
            expect(card.y).toBe(games.y);
            expect(games.width / card.width).toBeCloseTo(2, 1);

            const header = await boxOf('dashboard-header');
            const right = header.x + header.width;
            for (const box of [await boxOf('active-game-banner'), await boxOf('games-metric'), card]) {
                expect(box.x + box.width).toBeCloseTo(right, 0);
            }
        });

        await test.step('US-ANG-002 CA-13: the header of the card leads to all the games', async () => {
            await page.getByTestId('latest-games-all').click();
            await expect(page).toHaveURL(/\/games$/);
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
