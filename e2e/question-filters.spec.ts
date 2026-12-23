import { expect, test } from '@playwright/test';
import { createFilterBank } from './hub';

// Les plages de durée et de points du popover « Filtres avancés », contre le vrai hub (US-ANG-003 CA-4, CA-5, CA-7, hub US-006).
// La liste est d'abord réduite au thème du passage : la base peut contenir d'autres questions.

test('the questions are filtered by duration and points against the real hub', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const bank = await createFilterBank();
    const titles = page.getByTestId('question-title');
    const fill = async (testId: string, value: string) => {
        await page.getByTestId(testId).fill(value);
        await page.getByTestId(testId).press('Tab');
    };

    await page.goto('/content/questions');
    await page.getByTestId('filter-theme').selectOption(bank.themeId);
    await expect(titles).toHaveCount(3);
    await page.getByTestId('filter-advanced').click();

    await test.step('a duration range keeps the questions within it, bounds included', async () => {
        await fill('filter-duration-min', '20');
        await fill('filter-duration-max', '40');
        await expect(titles).toHaveText([bank.medium]);
        await expect(page.getByTestId('filter-advanced-count')).toHaveText('1');
    });

    await test.step('a points range combines with it', async () => {
        await fill('filter-points-min', '30');
        await expect(titles).toHaveCount(0);
        await expect(page.getByTestId('questions-empty')).toBeVisible();
        await expect(page.getByTestId('filter-advanced-count')).toHaveText('2');
    });

    await test.step('CA-7: the reset of the popover empties the ranges and keeps the theme', async () => {
        await page.getByTestId('filter-popover-reset').click();
        await expect(titles).toHaveCount(3);
        await expect(page.getByTestId('filter-popover')).toBeVisible();
    });

    await test.step('CA-5: an inverted range is marked and the list does not move', async () => {
        await fill('filter-points-max', '10');
        await expect(titles).toHaveText([bank.short]);
        await fill('filter-points-min', '30');
        await expect(page.getByTestId('filter-points-min')).toHaveAttribute('aria-invalid', 'true');
        await expect(titles).toHaveText([bank.short]);
    });

    await test.step('Escape closes the popover and gives the focus back to its button', async () => {
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('filter-popover')).toHaveCount(0);
        await expect(page.getByTestId('filter-advanced')).toBeFocused();
    });
});
