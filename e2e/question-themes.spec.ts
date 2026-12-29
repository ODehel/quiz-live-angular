import { randomUUID } from 'node:crypto';
import { expect, Page, test } from '@playwright/test';
import { createBankQuestion, createTheme } from './hub';

// Les thèmes du formulaire de question pendant leur chargement, en échec et sans aucun thème, dans un vrai navigateur et contre le vrai
// hub (US-ANG-003 CA-58 à CA-60). La liste des thèmes du formulaire (`limit=100`) est seule retenue ou remplacée par `page.route` ;
// le compteur de la sidebar (`limit=1`) et le reste vont au hub.
const formThemes = (url: URL) => url.pathname === '/api/v1/themes' && url.searchParams.get('limit') === '100';

// Les erreurs que la page laisse au gestionnaire global, hors celle que Chromium écrit pour toute réponse en échec.
function unhandledErrorsOf(page: Page): string[] {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
        if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text());
    });
    return errors;
}

test.describe('the themes of the question form', () => {
    test('CA-58: says it is loading them, then offers them', async ({ page }) => {
        const themeName = `E2E lent ${randomUUID().slice(0, 8)}`;
        const themeId = await createTheme(themeName);
        let release = () => {};
        const held = new Promise<void>(done => { release = done; });
        await page.route(formThemes, async route => {
            await held;
            await route.continue();
        });
        await page.goto('/content/questions/new');
        const select = page.getByTestId('theme-select');

        await expect(select).toBeDisabled();
        await expect(select.locator('option:checked')).toHaveText('Chargement des thèmes…');
        await page.getByTestId('title-input').fill('Une question écrite pendant le chargement');
        await expect(page.getByTestId('submit-question')).toBeEnabled();

        release();
        await expect(select).toBeEnabled();
        await expect(select.locator('option:checked')).toHaveText('— Sélectionner un thème —');
        await select.selectOption(themeId);
        await expect(page.getByTestId('title-input')).toHaveValue('Une question écrite pendant le chargement');
    });

    test('CA-59: says under the field that they cannot be loaded, and keeps the form', async ({ page }) => {
        const errors = unhandledErrorsOf(page);
        await page.route(formThemes, route => route.fulfill({ status: 500, json: { status: 500, error: 'INTERNAL_ERROR' } }));
        await page.goto('/content/questions/new');
        const select = page.getByTestId('theme-select');

        await expect(page.getByRole('alert')).toHaveText('Impossible de charger les thèmes. Rechargez la page pour réessayer.');
        await expect(select).toHaveAccessibleDescription('Impossible de charger les thèmes. Rechargez la page pour réessayer.');
        await expect(select).toBeEnabled();
        await expect(page.getByTestId('title-input')).toBeEditable();
        expect(errors).toEqual([]);

        await test.step('reloading the page, once the hub answers again, offers the themes', async () => {
            await page.unroute(formThemes);
            await page.reload();
            await expect(select.locator('option')).not.toHaveCount(1);
            await expect(page.getByTestId('themes-load-error')).toHaveCount(0);
        });
    });

    test('CA-60: points to the themes page when there is none', async ({ page }) => {
        await page.route(formThemes, route => route.fulfill({ status: 200, json: { data: [], page: 1, limit: 100, total: 0, total_pages: 0 } }));
        await page.goto('/content/questions/new');

        await expect(page.getByTestId('no-theme')).toHaveText('Aucun thème pour le moment. Créez un thème');
        // Le cyan des liens du design system (`--accent-secondary`) : le bleu par défaut du navigateur se lit mal sur le fond sombre.
        const link = page.getByRole('link', { name: 'Créez un thème' });
        await expect(link).toHaveCSS('color', 'rgb(77, 212, 232)');
        await link.click();
        await expect(page).toHaveURL('/content/themes');
    });

    test('CA-15: an edited question still goes back to the list when the themes cannot be loaded', async ({ page }) => {
        const question = await createBankQuestion();
        await page.route(formThemes, route => route.fulfill({ status: 500, json: { status: 500, error: 'INTERNAL_ERROR' } }));
        // La liste relit les thèmes pour ses filtres : seul le toast et le retour sont vérifiés ici.
        await page.goto(`/content/questions/${question.id}`);

        await expect(page.getByTestId('toast-message').filter({ hasText: 'La question n\'a pas pu être ouverte' })).toBeVisible();
        await expect(page).toHaveURL('/content/questions');
    });
});
