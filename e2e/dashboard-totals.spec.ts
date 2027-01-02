import { expect, Page, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { completeGame, createShortGame, deleteGame, ShortGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// Les totaux « Quiz » et « Parties jouées » du dashboard, contre le vrai hub (US-ANG-002 CA-3, décision #355) : lus en différence, le hub
// pouvant déjà contenir des données. C'est le hub qui prouve la règle : son total compte tous les statuts, et sa partie en cours est la première de sa liste.
async function totalsOf(page: Page): Promise<{ quizzes: number; games: number }> {
    await page.goto('/dashboard');
    const totalOf = async (testId: string) => {
        const value = page.getByTestId(testId);
        await expect(value).toHaveText(/^\d+$/);
        return Number(await value.textContent());
    };
    return { quizzes: await totalOf('quizzes-metric-value'), games: await totalOf('games-metric-value') };
}

test('counts the quizzes, and the games once they are finished', async ({ page }) => {
    const before = await totalsOf(page);
    let game: ShortGame | undefined;
    let buzzers: FakeBuzzer[] = [];

    try {
        await test.step('US-ANG-002 CA-3: a created game adds its quiz, and is not played yet', async () => {
            game = await createShortGame();
            expect(await totalsOf(page)).toEqual({ quizzes: before.quizzes + 1, games: before.games });
        });

        await test.step('US-ANG-002 CA-3: a started game is not counted either', async () => {
            buzzers = await startGameWithBuzzers(page, game!, ['01', '02']);
            expect((await totalsOf(page)).games).toBe(before.games);
        });

        await test.step('US-ANG-002 CA-3: the game counts once it is finished', async () => {
            await completeGame(game!.id);
            expect((await totalsOf(page)).games).toBe(before.games + 1);
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        if (game !== undefined) await deleteGame(game.id);
    }
});
