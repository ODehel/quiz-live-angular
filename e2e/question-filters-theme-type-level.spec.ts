import { expect, Page, test } from '@playwright/test';
import { createMixedBank } from './hub';

// Les filtres de thème, de type et de niveau de la liste des questions, contre le vrai hub (US-ANG-003 CA-4, CA-5, CA-7, hub US-006).
// Les durées et les points ont leur propre scénario (`question-filters.spec.ts`). La base peut contenir d'autres questions : la liste est
// d'abord réduite au thème du passage, et les titres sont lus sans compter sur l'ordre du hub.

const titlesOf = (page: Page) => async () => (await page.getByTestId('question-title').allInnerTexts()).sort();

test('the questions are filtered by theme, type and level against the real hub', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const bank = await createMixedBank();
    const titles = titlesOf(page);
    const expectTitles = (expected: string[]) => expect.poll(titles).toEqual([...expected].sort());

    await page.goto('/content/questions');

    await test.step('US-ANG-003 CA-4: a theme keeps its own questions', async () => {
        await page.getByTestId('filter-theme').selectOption(bank.themeId);
        await expectTitles([bank.easyMcq, bank.speed, bank.hardMcq]);
        await page.getByTestId('filter-theme').selectOption(bank.otherThemeId);
        await expectTitles([bank.otherSpeed]);
        await page.getByTestId('filter-theme').selectOption(bank.themeId);
        await expectTitles([bank.easyMcq, bank.speed, bank.hardMcq]);
    });

    await test.step('US-ANG-003 CA-4: the type buttons keep one type, "Tous" gives them all back', async () => {
        await page.getByTestId('filter-type-MCQ').click();
        await expect(page.getByTestId('filter-type-MCQ')).toHaveAttribute('aria-pressed', 'true');
        await expectTitles([bank.easyMcq, bank.hardMcq]);
        await expect(page.getByTestId('question-type')).toHaveText(['MCQ', 'MCQ']);
        await page.getByTestId('filter-type-SPEED').click();
        await expectTitles([bank.speed]);
        await expect(page.getByTestId('question-type')).toHaveText(['SPEED']);
        await page.getByTestId('filter-type-ALL').click();
        await expectTitles([bank.easyMcq, bank.speed, bank.hardMcq]);
    });

    await test.step('US-ANG-003 CA-4: the theme and the type combine, no match shows the empty message', async () => {
        await page.getByTestId('filter-theme').selectOption(bank.otherThemeId);
        await page.getByTestId('filter-type-MCQ').click();
        await expect(page.getByTestId('question-title')).toHaveCount(0);
        await expect(page.getByTestId('questions-empty')).toBeVisible();
    });

    await test.step('US-ANG-003 CA-7: the reset empties every filter at once', async () => {
        await page.getByTestId('filter-reset').click();
        await expect(page.getByTestId('filter-theme')).toHaveValue('');
        await expect(page.getByTestId('filter-type-ALL')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByTestId('questions-empty')).toHaveCount(0);
        await expect(page.getByTestId('question-card').first()).toBeVisible();
    });

    await test.step('US-ANG-003 CA-4, CA-5: the level range keeps the questions within it, bounds included', async () => {
        await page.getByTestId('filter-theme').selectOption(bank.themeId);
        await expectTitles([bank.easyMcq, bank.speed, bank.hardMcq]);
        await page.getByTestId('filter-advanced').click();
        await page.getByTestId('filter-level-min').selectOption('3');
        await expectTitles([bank.speed, bank.hardMcq]);
        await page.getByTestId('filter-level-max').selectOption('3');
        await expectTitles([bank.speed]);
        await expect(page.getByTestId('filter-advanced-count')).toHaveText('1');
    });

    await test.step('US-ANG-003 CA-5: an inverted level range is marked and the list does not move', async () => {
        await page.getByTestId('filter-level-min').selectOption('5');
        await expect(page.getByTestId('filter-level-min')).toHaveAttribute('aria-invalid', 'true');
        await expectTitles([bank.speed]);
    });

    await test.step('the level range combines with the type', async () => {
        await page.getByTestId('filter-level-min').selectOption('1');
        await page.getByTestId('filter-level-max').selectOption('5');
        await page.keyboard.press('Escape');
        await page.getByTestId('filter-type-MCQ').click();
        await expectTitles([bank.easyMcq, bank.hardMcq]);
    });
});
