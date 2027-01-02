import { expect, test } from '@playwright/test';
import { createQuizSearchBank } from './hub';

// Les cards de la liste des quiz en grille responsive (US-ANG-004 CA-17 : `auto-fill`, `minmax(320px, 1fr)`), dans un vrai navigateur :
// le nombre de colonnes suit la largeur, une card ne passe jamais sous 320 px.
test('lays the quiz cards out in a grid that follows the width (US-ANG-004 CA-17)', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const bank = await createQuizSearchBank();
    const cards = page.getByTestId('quiz-card').filter({ hasText: bank.run });
    const boxes = async () => Promise.all((await cards.all()).map(async card => {
        const box = await card.boundingBox();
        if (box === null) {
            throw new Error('a quiz card has no box: it is not displayed');
        }
        return box;
    }));
    const columns = async () => new Set((await boxes()).map(({ x }) => Math.round(x))).size;

    await page.goto('/content/quizzes');
    await expect(cards).toHaveCount(3);

    await test.step('wide: the three cards share a row, each at least 320 px wide, all of the same width', async () => {
        await page.setViewportSize({ width: 1440, height: 900 });
        expect(await columns()).toBe(3);
        const widths = (await boxes()).map(({ width }) => Math.round(width));
        expect(Math.min(...widths)).toBeGreaterThanOrEqual(320);
        expect(new Set(widths).size).toBe(1);
    });

    await test.step('narrower: fewer columns, never a card under 320 px', async () => {
        await page.setViewportSize({ width: 1000, height: 900 });
        await expect.poll(columns).toBe(2);
        expect(Math.min(...(await boxes()).map(({ width }) => width))).toBeGreaterThanOrEqual(320);
    });

    await test.step('narrow: the cards are stacked in one column', async () => {
        await page.setViewportSize({ width: 700, height: 900 });
        await expect.poll(columns).toBe(1);
        expect(Math.min(...(await boxes()).map(({ width }) => width))).toBeGreaterThanOrEqual(320);
    });
});
