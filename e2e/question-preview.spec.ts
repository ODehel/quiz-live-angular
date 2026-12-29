import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { attachMedia, createBankQuestion, createTheme } from './hub';
import { jpegBuffer } from './media-files';

// L'aperçu « Aperçu pilotage » du formulaire de question, dans un vrai navigateur et contre le vrai hub (US-ANG-003 CA-52 à CA-57).

test.describe('the preview of a question beside its form', () => {
    test('follows an MCQ as it is written, stays in view, and shows its correction', async ({ page }) => {
        const themeName = `E2E aperçu ${randomUUID().slice(0, 8)}`;
        const themeId = await createTheme(themeName);
        const preview = page.getByRole('region', { name: 'Aperçu pilotage' });
        await page.goto('/content/questions/new');

        // Une icône absente de la liste d'`app.config.ts` ne casse pas la page : elle manque sans bruit.
        await expect(preview.locator('#question-preview-title svg')).toHaveCount(1);

        await test.step('CA-56: an empty form has stand-ins, not blanks', async () => {
            await expect(preview.getByTestId('question-title')).toHaveText('L\'énoncé s\'affichera ici');
            await expect(preview.getByTestId('choice-text')).toHaveText(['Choix 1', 'Choix 2', 'Choix 3', 'Choix 4']);
        });

        await test.step('CA-52, CA-53: the preview follows every field', async () => {
            await page.getByTestId('theme-select').selectOption(themeId);
            await page.getByTestId('title-input').fill('Quelle est la capitale de l\'Australie ?');
            await page.getByTestId('points-input').fill('20');
            await page.getByTestId('duration-input').fill('45');
            for (const [index, choice] of ['Sydney', 'Melbourne', 'Canberra', 'Perth'].entries()) {
                await page.getByTestId('choice-input').nth(index).fill(choice);
            }
            await expect(preview.getByTestId('theme-tag')).toHaveText(themeName);
            await expect(preview.getByTestId('question-title')).toHaveText('Quelle est la capitale de l\'Australie ?');
            await expect(preview.getByTestId('points')).toHaveText('+20');
            await expect(preview.getByTestId('chrono')).toHaveText('45s');
            await expect(preview.getByTestId('choice-text')).toHaveText(['Sydney', 'Melbourne', 'Canberra', 'Perth']);
        });

        await test.step('CA-52: it is still in view at the bottom of the form', async () => {
            await page.getByTestId('submit-question').scrollIntoViewIfNeeded();
            await expect(preview.getByTestId('question-title')).toBeInViewport();
        });

        await test.step('CA-54: the correction needs a right answer, then shows it', async () => {
            await preview.getByRole('button', { name: 'Correction' }).click();
            await expect(preview.getByTestId('preview-no-correct')).toBeVisible();
            await page.getByTestId('choice-correct').nth(2).check();
            await expect(preview.getByTestId('preview-no-correct')).toHaveCount(0);
            await expect(preview.locator('[data-testid="choice"][data-state="correct"]')).toContainText('Canberra');
        });

        await test.step('CA-52: under 1100 px, it goes below the form', async () => {
            await page.setViewportSize({ width: 1000, height: 900 });
            const form = (await page.getByTestId('media-group').boundingBox())!;
            expect((await preview.boundingBox())!.y).toBeGreaterThan(form.y + form.height);
        });
    });

    test('shows a SPEED question of the hub before and after the buzz, with its media', async ({ page }) => {
        const question = await createBankQuestion();
        await page.goto('/content/questions');
        await attachMedia(question.id, 'image', await jpegBuffer(page, '#c83c78'));
        const preview = page.getByRole('region', { name: 'Aperçu pilotage' });
        await page.goto(`/content/questions/${question.id}`);

        await expect(preview.getByTestId('question-title')).toHaveText(question.title);
        await expect(preview.getByTestId('expected-answer')).toHaveText('Everest');
        await expect(preview.getByTestId('validate')).toHaveCount(0);
        await expect(preview.getByTestId('preview-media')).toHaveText(['Avec image']);

        await preview.getByRole('button', { name: 'Après buzz' }).click();
        await expect(preview.getByTestId('question-banner')).toHaveText('Buzz reçu');
        await expect(preview.getByTestId('validate')).toBeDisabled();
        await expect(preview.getByTestId('invalidate')).toBeDisabled();

        // Sous le formulaire, l'aperçu s'élargit sans atteindre la largeur du pilotage : la réponse tient sur une ligne, les boutons gardent leur hauteur.
        for (const width of [990, 1100, 1101, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            expect((await preview.getByTestId('validate').boundingBox())!.height, `the buttons at ${width} px`).toBeLessThan(50);
            expect((await preview.getByTestId('expected-answer').boundingBox())!.height, `the answer at ${width} px`).toBeLessThan(40);
        }

        await page.getByTestId('media-remove-image').click();
        await page.getByRole('dialog').getByRole('button', { name: 'Retirer' }).click();
        await expect(preview.getByTestId('preview-media')).toHaveCount(0);
    });
});
