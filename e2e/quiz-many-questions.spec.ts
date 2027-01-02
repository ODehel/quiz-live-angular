import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { createQuestionsBeyondTheFirstHundred } from './hub';

// Composer puis rouvrir un quiz dont les questions ne sont pas parmi les cent plus récentes, contre le vrai hub, dont les pages
// s'arrêtent à 100 (US-ANG-011 CA-1, CA-2, CA-11, CA-12).
test('CA-12: questions beyond the hundred most recent can be chosen, and keep their titles when the quiz is opened again', async ({ page }) => {
    const titles = await createQuestionsBeyondTheFirstHundred();
    const name = `E2E ${randomUUID().slice(0, 8)} Anciennes`;
    const chosen = page.getByTestId('selected-title');

    await test.step('CA-12: they are offered, and the quiz is created with them', async () => {
        await page.goto('/content/quizzes/new');
        await page.getByTestId('name-input').fill(name);
        for (const title of titles) await page.getByRole('checkbox', { name: title, exact: true }).check();
        await expect(chosen).toHaveText(titles);
        await page.getByTestId('submit-quiz').click();
        await expect(page).toHaveURL('/content/quizzes');
    });

    await test.step('CA-2, CA-11: the quiz opens with the title of each of them, in its order', async () => {
        await page.getByTestId('quiz-card').filter({ hasText: name }).getByTestId('quiz-edit').click();
        await expect(page.getByTestId('name-input')).toHaveValue(name);
        await expect(chosen).toHaveText(titles);
    });
});
