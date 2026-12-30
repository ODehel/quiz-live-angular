import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// Le panneau « Son » de la colonne de droite à 1440 × 900 (US-ANG-005 CA-11 à CA-19, US-ANG-008 CA-71) : le bouton « Cibles » est dans la ligne du
// jingle (décision d'Olivier du 2026-12-30, #343), donc le select prend la place que les deux boutons lui laissent : il remplit la ligne jusqu'au bouton
// (écart de 8 px), la ligne ne déborde pas du panneau, et le select ne s'écrase pas. Son texte, lui, est tronqué (« — Choisir un jingl… », dette de DEBTS.md).
// Un navigateur est la seule preuve : jsdom ne calcule ni la largeur ni le rendu. La partie est abandonnée à la fin.
test('fills the jingle row of the sound panel with the select, between the column edge and the targets button', async ({ page }) => {
    const game = await createShortGame(20, ['Alice', 'Bob']);
    const buzzers: FakeBuzzer[] = [];

    try {
        buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
        const box = async (testId: string) => (await page.getByTestId(testId).boundingBox())!;
        const panel = (await page.locator('app-sound-panel').boundingBox())!;
        const select = await box('jingle-select');
        const targets = await box('targets-toggle');
        const send = await box('send-jingle');

        expect(select.width).toBeGreaterThanOrEqual(80);
        expect(Math.abs(targets.x - (select.x + select.width) - 8)).toBeLessThanOrEqual(1);
        expect(Math.abs(send.x - (targets.x + targets.width) - 8)).toBeLessThanOrEqual(1);
        // Le panneau a 1 px de bordure et 12 px de remplissage.
        expect(send.x + send.width).toBeLessThanOrEqual(panel.x + panel.width - 13 + 1);
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
