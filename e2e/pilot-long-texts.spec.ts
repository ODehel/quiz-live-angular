import { expect, Locator, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// Aucun texte tronqué au pilotage (US-ANG-008 CA-73), dans un vrai navigateur : un titre de 230 caractères (le hub en accepte 250, avec le
// suffixe du passage) et des propositions de 40 caractères passent à la ligne, jamais de « … », rien ne dépasse de sa boîte.
const LONG_TITLE = `${'Quelle ville a vu naître le peintre qui a représenté la scène la plus célèbre de ce musée, '.repeat(3).slice(0, 229)}?`;
const LONG_CHOICES = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map(word => `${word} d'une longueur de quarante caractères`.padEnd(40, '.').slice(0, 40));

// La mise en forme d'un texte : passe à la ligne (plus haut qu'une ligne), sans « … » ni contenu coupé.
async function layoutOf(text: Locator) {
    return text.evaluate(element => {
        const style = getComputedStyle(element);
        return {
            ellipsis: style.textOverflow === 'ellipsis',
            clippedX: element.scrollWidth > element.clientWidth + 1,
            clippedY: element.scrollHeight > element.clientHeight + 1,
            lines: Math.round(element.getBoundingClientRect().height / parseFloat(style.lineHeight)),
            fontSize: style.fontSize,
        };
    });
}

test('wraps a long title and long choices instead of truncating them (US-ANG-008 CA-73)', async ({ page }) => {
    page.setDefaultTimeout(15_000);
    const game = await createShortGame(undefined, undefined, LONG_TITLE, LONG_CHOICES);
    let buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started, the long question is triggered', async () => {
            buzzers = await startGameWithBuzzers(page, game, ['01', '02']);
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
        });

        await test.step('the title goes to the line at 18 px, whole', async () => {
            const layout = await layoutOf(page.getByTestId('question-title'));
            expect(layout).toMatchObject({ ellipsis: false, clippedX: false, clippedY: false, fontSize: '18px' });
            expect(layout.lines).toBeGreaterThanOrEqual(2);
        });

        await test.step('every choice goes to the line, at most two lines, whole', async () => {
            await page.getByTestId('show-choices').click();
            await expect(page.getByTestId('choice-text')).toHaveText(LONG_CHOICES);
            for (const text of await page.getByTestId('choice-text').all()) {
                const layout = await layoutOf(text);
                expect(layout).toMatchObject({ ellipsis: false, clippedX: false, clippedY: false });
                expect(layout.lines).toBeLessThanOrEqual(2);
            }
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id).catch((error: unknown) => console.error('Cleanup of the long texts scenario failed:', error));
    }
});
