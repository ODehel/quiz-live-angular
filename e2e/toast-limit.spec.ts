import { expect, test } from '@playwright/test';
import { createShortGame, deleteGame } from './hub';

// Une erreur se voit même quand cinq toasts sont déjà à l'écran (décision #357), contre le vrai hub. Une partie attend dans son lobby :
// chaque création refusée (409) laisse un toast « Reprendre la partie » sans durée, cinq refus remplissent donc la pile.
test('shows a new error when five toasts are already on screen', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const game = await createShortGame();
    const toasts = page.getByTestId('toast-message');
    const create = page.getByTestId('create-game');

    try {
        await page.goto('/games/new');
        await page.getByTestId('quiz-select').selectOption({ label: game.quizName });
        const names = page.getByTestId('participant-input');
        for (let index = 0; index < await names.count(); index++) {
            await names.nth(index).fill(`Joueur ${index + 1}`);
        }

        for (let refusals = 1; refusals <= 5; refusals++) {
            await create.click();
            await expect(toasts).toHaveCount(refusals);
        }

        // Le réseau tombe au sixième essai : une autre erreur, qui doit se voir. Au clavier : la pile de toasts recouvre « Créer la partie ».
        await page.route('**/api/v1/games', route => route.request().method() === 'POST' ? route.abort() : route.fallback());
        await create.press('Enter');

        await expect(toasts.last()).toHaveText('La partie n\'a pas pu être créée');
        await expect(toasts.last()).toBeInViewport();
        await expect(toasts).toHaveCount(5);
    } finally {
        await deleteGame(game.id);
    }
});
