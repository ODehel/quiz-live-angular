import { randomUUID } from 'node:crypto';
import { expect, Page, test } from '@playwright/test';
import { createBankQuestion, createTheme } from './hub';
import { SecondAdmin } from './second-admin';

// Quitter un formulaire dont la saisie serait perdue, dans un vrai navigateur et contre le vrai hub (US-ANG-003 CA-61, US-ANG-011 CA-30) :
// la modale recouvre vraiment la page, le retour arrière et le rechargement sont ceux du navigateur.
const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Quitter sans sauvegarder ?' });

test('CA-30: a quiz being composed is not lost by a click elsewhere or by the back button', async ({ page }) => {
    await createBankQuestion();
    await page.goto('/content/quizzes');
    await page.getByRole('button', { name: 'Nouveau quiz' }).click();
    const name = page.getByTestId('name-input');
    const counter = page.getByTestId('counter');

    await test.step('an untouched form is left at once', async () => {
        await expect(name).toBeVisible();
        await page.getByTestId('cancel-quiz').click();
        await expect(page).toHaveURL('/content/quizzes');
        await page.getByRole('button', { name: 'Nouveau quiz' }).click();
    });

    await name.fill('Soirée famille');
    await page.getByTestId('bank-checkbox').first().check();

    await test.step('the sidebar asks first, and Escape goes back to the form as it was', async () => {
        await page.getByTestId('nav-dashboard').click();
        await expect(dialogOf(page)).toHaveAccessibleDescription('Vous avez des modifications non enregistrées. Si vous quittez maintenant, elles seront perdues.');
        await page.keyboard.press('Escape');
        await expect(dialogOf(page)).toHaveCount(0);
        await expect(page).toHaveURL('/content/quizzes/new');
        await expect(name).toHaveValue('Soirée famille');
        await expect(counter).toHaveText('1 / 10 minimum');
    });

    await test.step('the back button asks too, and "Continuer l\'édition" stays', async () => {
        await page.goBack();
        await dialogOf(page).getByRole('button', { name: 'Continuer l\'édition' }).click();
        await expect(page).toHaveURL('/content/quizzes/new');
        await expect(name).toHaveValue('Soirée famille');
    });

    await test.step('"Quitter quand même" leaves for the page asked for', async () => {
        await page.getByTestId('nav-dashboard').click();
        await dialogOf(page).getByRole('button', { name: 'Quitter quand même' }).click();
        await expect(page).toHaveURL('/dashboard');
        await expect(dialogOf(page)).toHaveCount(0);
    });
});

test('CA-61: a question being written is protected until it is saved', async ({ page }) => {
    const themeId = await createTheme(`E2E sortie ${randomUUID().slice(0, 8)}`);
    await page.goto('/content/questions/new');
    await page.getByTestId('title-input').fill(`Quelle est la planète rouge ? (${randomUUID().slice(0, 8)})`);

    await test.step('"Annuler" asks first', async () => {
        await page.getByTestId('cancel-question').click();
        await dialogOf(page).getByRole('button', { name: 'Continuer l\'édition' }).click();
        await expect(page).toHaveURL('/content/questions/new');
    });

    await test.step('reloading the page makes the browser ask, and refusing keeps the form', async () => {
        const asked = page.waitForEvent('dialog');
        // Le rechargement refusé ne finit jamais : seule la question du navigateur est attendue.
        void page.evaluate(() => location.reload()).catch(() => undefined);
        const dialog = await asked;
        expect(dialog.type()).toBe('beforeunload');
        await dialog.dismiss();
        await expect(page.getByTestId('title-input')).toHaveValue(/Quelle est la planète rouge/);
    });

    await test.step('once saved, the form goes back to the list without asking', async () => {
        await page.getByTestId('type-speed').click();
        await page.getByTestId('theme-select').selectOption(themeId);
        await page.getByTestId('answer-input').fill('Mars');
        await page.getByTestId('submit-question').click();
        await expect(page).toHaveURL('/content/questions');
        await expect(page.getByTestId('toast-message')).toHaveText('Question créée');
        await expect(dialogOf(page)).toHaveCount(0);
    });
});

test('CA-61: the error page opens over a confirmation still waiting, and closes it', async ({ page }) => {
    await page.goto('/content/questions/new');
    await page.getByTestId('title-input').fill('Une question jamais enregistrée');
    await page.getByTestId('cancel-question').click();
    await expect(dialogOf(page)).toBeVisible();

    const second = await SecondAdmin.connect();
    try {
        await expect(page).toHaveURL('/error');
        await expect(dialogOf(page)).toHaveCount(0);
    } finally {
        second.close();
    }
});
