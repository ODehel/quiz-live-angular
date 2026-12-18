import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// Le panneau « Son » de la colonne de droite à 1440 × 900 (US-ANG-005 CA-11 à CA-19, US-ANG-008 CA-71) : le texte du select des jingles
// tient en entier dans la colonne de 340 px, au lieu de finir par « — Choisir un jingl ». Un navigateur est la seule preuve : jsdom
// ne calcule ni la largeur ni le rendu du texte. La partie est abandonnée à la fin.
test('shows the whole jingle menu text in the sound panel of the right column', async ({ page }) => {
    const game = await createShortGame(20, ['Alice', 'Bob']);
    const buzzers: FakeBuzzer[] = [];

    try {
        buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
        const select = page.getByTestId('jingle-select');
        await expect(select).toBeVisible();

        const { textWidth, room } = await select.evaluate((element: HTMLSelectElement) => {
            const style = getComputedStyle(element);
            const context = document.createElement('canvas').getContext('2d')!;
            context.font = style.font;
            const text = element.selectedOptions[0].textContent!.trim();
            // Le triangle du select occupe une vingtaine de pixels à droite du texte.
            const arrow = 20;
            return {
                textWidth: context.measureText(text).width,
                room: element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - arrow,
            };
        });
        expect(room).toBeGreaterThanOrEqual(textWidth);
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
