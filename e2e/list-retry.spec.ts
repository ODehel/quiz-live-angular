import { expect, test } from '@playwright/test';

// Une liste qui n'a pas pu être chargée se redemande sans recharger la page (décision #359), contre le vrai hub : la lecture est
// coupée au réseau, puis rétablie avant le clic. `loaded` : ce que l'écran montre d'une liste connue, vide ou non.
const lists = [
    { path: '/content/quizzes', resource: 'quizzes', error: 'quizzes-error', message: 'Impossible de charger les quiz.', loaded: ['quiz-total'] },
    { path: '/content/sounds', resource: 'sounds', error: 'sounds-error', message: 'Impossible de charger les jingles.', loaded: ['sounds-empty', 'sounds-grid'] },
    { path: '/content/themes', resource: 'themes', error: 'themes-error', message: 'Impossible de charger les thèmes.', loaded: ['empty-state', 'theme-total'] },
    { path: '/content/questions', resource: 'questions', error: 'questions-error', message: 'Impossible de charger les questions.', loaded: ['question-total'] },
    { path: '/games', resource: 'games', error: 'games-error', message: 'Impossible de charger les parties.', loaded: ['games-empty', 'games-table'] },
];

for (const { path, resource, error, message, loaded } of lists) {
    test(`shows the list of ${path} on "Réessayer" once the hub answers again`, async ({ page }) => {
        const route = `**/api/v1/${resource}?*`;
        await page.route(route, request => request.abort());
        await page.goto(path);
        const failure = page.getByTestId(error);
        await expect(failure.getByRole('alert')).toHaveText(message);

        // Le deuxième échec est attendu : la demande part après le clic, rétablir la lecture avant elle la laisserait aboutir.
        // `limit=1` : les compteurs de la barre latérale, coupés eux aussi.
        const secondFailure = page.waitForEvent('requestfailed', request => {
            const { pathname, searchParams } = new URL(request.url());
            return pathname === `/api/v1/${resource}` && searchParams.get('limit') !== '1';
        });
        await failure.getByRole('button', { name: 'Réessayer' }).click();
        await secondFailure;
        await expect(failure.getByRole('button', { name: 'Réessayer' })).toBeFocused();

        await page.unroute(route);
        await failure.getByRole('button', { name: 'Réessayer' }).click();

        await expect(page.locator(loaded.map(testId => `[data-testid="${testId}"]`).join(', '))).toBeVisible();
        await expect(failure).toHaveCount(0);
    });
}
