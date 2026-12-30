import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createJingle, createShortGame, deleteGame, deleteJingle } from './hub';
import { startGameWithBuzzers } from './lobby';

// Le ciblage d'un jingle contre le vrai hub, avec deux faux buzzers (US-ANG-005 CA-16, CA-17) : le jingle choisi n'arrive qu'aux
// buzzers cochés ; avec « Tous », aux deux. L'absence d'un message se prouve par un aller-retour du buzzer avec le hub
// (`roundTrip`), pas par un délai. La partie et le jingle sont supprimés à la fin.
test.describe('the buzzers targeted by a jingle, against the real hub', () => {
    test('plays the jingle on the checked buzzer only, then on both with "Tous"', async ({ page }) => {
        const game = await createShortGame(20, ['Alice', 'Bob']);
        const jingle = await createJingle();
        const buzzers: FakeBuzzer[] = [];

        try {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
            const [first, second] = buzzers;
            await page.getByTestId('jingle-select').selectOption({ label: jingle.name });
            await expect(page.getByTestId('targets-toggle')).toHaveText('Cibles : Tous');
            await page.getByTestId('targets-toggle').click();
            await expect(page.getByTestId('target-buzzer')).toHaveCount(2);

            await page.getByTestId('target-buzzer').nth(1).check();
            await expect(page.getByTestId('targets-toggle')).toHaveText('Cibles : 1 buzzer');
            await expect(page.getByTestId('target-all')).not.toBeChecked();
            await page.getByTestId('send-jingle').click();

            const played = await second.waitFor('play_sound_url');
            expect(played['sound_id']).toBe(jingle.id);
            await first.roundTrip();
            expect(first.receivedTypes()).not.toContain('play_sound_url');

            await page.getByTestId('targets-toggle').click();
            await page.getByTestId('target-all').check();
            await expect(page.getByTestId('target-buzzer').nth(1)).not.toBeChecked();
            await page.getByTestId('send-jingle').click();

            await expect(page.getByTestId('targets-toggle')).toHaveText('Cibles : Tous');
            expect((await first.waitFor('play_sound_url'))['sound_id']).toBe(jingle.id);
            expect((await second.waitFor('play_sound_url'))['sound_id']).toBe(jingle.id);
        } finally {
            buzzers.forEach(buzzer => buzzer.close());
            await deleteGame(game.id);
            await deleteJingle(jingle.id);
        }
    });

    // CA-16 : à 1440 × 900 avec dix buzzers, le popover se superpose au reste : il ne change ni la hauteur du panneau « Son » ni celle de la colonne,
    // il n'est coupé par aucun `overflow` (le point de chacun de ses coins est un point du popover) et se ferme à Échap, le focus revenu au bouton.
    // Le classement de dix lignes qui tient sans défilement est prouvé par `pilot-ranking.spec.ts`.
    test('overlays the page with ten buzzers, without changing the height of the sound panel nor of the column', async ({ page }) => {
        const game = await createShortGame(20, ['Alice', 'Bob', 'Chloé', 'David', 'Emma', 'Farid', 'Gaëlle', 'Hugo', 'Inès', 'Jules']);
        const buzzers: FakeBuzzer[] = [];

        try {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']));
            const heights = () => page.evaluate(() => ({
                panel: document.querySelector('app-sound-panel')!.getBoundingClientRect().height,
                column: document.querySelector('.right-col')!.getBoundingClientRect().height,
                page: document.documentElement.scrollHeight,
            }));
            const closed = await heights();

            await page.getByTestId('targets-toggle').click();
            await expect(page.getByTestId('target-buzzer')).toHaveCount(10);
            const popover = page.getByTestId('targets-popover');
            await expect(popover).toBeInViewport({ ratio: 1 });
            expect(await heights()).toEqual(closed);
            // Les points sont pris à 14 px des coins, hors de leur arrondi (12 px).
            const hidden = await popover.evaluate(element => {
                const { left, right, top, bottom } = element.getBoundingClientRect();
                const inset = 14;
                return [[left + inset, top + inset], [right - inset, top + inset], [left + inset, bottom - inset], [right - inset, bottom - inset]]
                    .filter(([x, y]) => !element.contains(document.elementFromPoint(x, y)));
            });
            expect(hidden).toEqual([]);

            await page.keyboard.press('Escape');
            await expect(popover).toHaveCount(0);
            await expect(page.getByTestId('targets-toggle')).toBeFocused();
            expect(await heights()).toEqual(closed);
        } finally {
            buzzers.forEach(buzzer => buzzer.close());
            await deleteGame(game.id);
        }
    });

    // CA-16 : le bouton « Cibles » est dans la ligne du jingle, à 1440 × 900 : même ligne que le select et « Envoyer » (leurs milieux à 1 px près),
    // et le panneau ne grandit pas (deux rangées sous la tête, aucune troisième). Le classement de dix lignes est prouvé par `pilot-ranking.spec.ts`.
    test('keeps the targets button on the row of the jingle select, without adding height to the sound panel', async ({ page }) => {
        const game = await createShortGame(20, ['Alice', 'Bob']);
        const buzzers: FakeBuzzer[] = [];

        try {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
            const middle = async (testId: string) => {
                const box = (await page.getByTestId(testId).boundingBox())!;
                return box.y + box.height / 2;
            };
            const select = await middle('jingle-select');
            expect(Math.abs((await middle('targets-toggle')) - select)).toBeLessThanOrEqual(1);
            expect(Math.abs((await middle('send-jingle')) - select)).toBeLessThanOrEqual(1);
            await expect(page.locator('app-sound-panel .sound-body > *')).toHaveCount(2);
        } finally {
            buzzers.forEach(buzzer => buzzer.close());
            await deleteGame(game.id);
        }
    });
});
