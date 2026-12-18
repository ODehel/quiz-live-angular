import { expect, Locator, Page, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// Le glisser des buzzers sur la table contre le vrai hub (US-ANG-008 CA-81, CA-82, décision #311) : trois joueurs, la partie démarrée et
// laissée entre deux questions. Le plan verrouillé ne bouge pas ; déverrouillé, Bob se glisse aimanté sur 10 px, Chloé et Alice restent
// dans le plan ; « Terminer » le reverrouille ; après un rechargement et la reprise de la partie par « Voir », chaque tuile est à sa place.
// La partie est abandonnée à la fin, ce qui libère le hub. Chaque étape cite les critères d'acceptation qu'elle prouve.
test('moves the buzzers on the table and finds them at their place after a reload', async ({ page }) => {
    const game = await createShortGame(20, ['Alice', 'Bob', 'Chloé']);
    const [alice, bob, chloe] = game.participants;
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby with the buzzers of Alice, Bob and Chloé', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02', '03']));
            await expect(page.getByTestId('seat-name')).toHaveText([alice, bob, chloe]);
        });

        await test.step('US-ANG-008 CA-81: the plan is locked by default, a tile does not move', async () => {
            await expect(lock(page)).toHaveText('Déplacer');
            await expect(lock(page)).toHaveAttribute('title', 'Déverrouiller pour glisser les buzzers');
            await expect(page.getByTestId('seat-grip')).toHaveCount(0);
            const before = await placeOf(page, bob);
            await dragBy(page, seatOf(page, bob), 120, 70);
            expect(await placeOf(page, bob)).toEqual(before);
        });

        await test.step('US-ANG-008 CA-81: « Déplacer » unlocks the plan: « Terminer », the banner, a grip on each tile', async () => {
            await lock(page).click();
            await expect(lock(page)).toHaveText('Terminer');
            await expect(page.getByTestId('edit-banner')).toHaveText('Glissez chaque buzzer à la place de son joueur · gardé dans ce navigateur');
            await expect(page.getByTestId('seat-grip')).toHaveCount(3);
            await expect(page.locator('.plan')).toHaveClass(/editing/);
        });

        await test.step('US-ANG-008 CA-81: Bob follows the mouse, snapped on 10 px', async () => {
            const before = await placeOf(page, bob);
            await dragBy(page, seatOf(page, bob), -123, -67);
            const after = await placeOf(page, bob);
            expect(after.x).toBeCloseTo(Math.round((before.x - 123) / 10) * 10, 0);
            expect(after.y).toBeCloseTo(Math.round((before.y - 67) / 10) * 10, 0);
        });

        await test.step('US-ANG-008 CA-81: Chloé and Alice, dragged past the edges, stay within the plan', async () => {
            const plan = await page.locator('.plan').evaluate((element: HTMLElement) => ({ width: element.clientWidth, height: element.clientHeight }));
            await dragBy(page, seatOf(page, chloe), plan.width * 2, plan.height * 2);
            const corner = await placeOf(page, chloe);
            expect(corner.x).toBeCloseTo(plan.width - 150, 0);
            expect(corner.y).toBeCloseTo(plan.height - 58, 0);
            await dragBy(page, seatOf(page, alice), -plan.width * 2, -plan.height * 2);
            // Rendue, une tuile garde 14 px en haut pour l'étiquette du buzzeur (`px` de la maquette, CA-82).
            expect(await placeOf(page, alice)).toEqual({ x: 0, y: 14 });
        });

        const places: Record<string, { x: number; y: number }> = {};
        await test.step('US-ANG-008 CA-81: « Terminer » locks the plan again, a tile no longer moves', async () => {
            await lock(page).click();
            await expect(lock(page)).toHaveText('Déplacer');
            await expect(page.getByTestId('edit-banner')).toHaveCount(0);
            await expect(page.getByTestId('seat-grip')).toHaveCount(0);
            for (const name of [alice, bob, chloe]) places[name] = await placeOf(page, name);
            await dragBy(page, seatOf(page, bob), -200, 0);
            expect(await placeOf(page, bob)).toEqual(places[bob]);
        });

        await test.step('US-ANG-008 CA-82: after a reload, the game resumed by « Voir » shows each tile at its place, the plan locked', async () => {
            await page.reload();
            await expect(page).toHaveURL(/\/dashboard$/);
            await page.getByTestId('nav-games').click();
            await page.getByTestId('game-row').filter({ hasText: game.quizName }).getByTestId('game-view').click();
            await expect(page).toHaveURL(/\/pilot\/play$/);
            await expect(page.getByTestId('seat-name')).toHaveText([alice, bob, chloe]);
            await expect(lock(page)).toHaveText('Déplacer');
            for (const name of [alice, bob, chloe]) {
                const place = await placeOf(page, name);
                expect(place.x).toBeCloseTo(places[name].x, 0);
                expect(place.y).toBeCloseTo(places[name].y, 0);
            }
        });

        await test.step('the game is abandoned, which frees the hub', async () => {
            await page.getByTestId('abandon-game').click();
            await page.getByTestId('confirm').click();
            await expect(page.getByTestId('toast-message')).toHaveText('Partie annulée');
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});

function lock(page: Page): Locator {
    return page.getByTestId('table-lock');
}

// La tuile d'un joueur sur la table (US-ANG-008 CA-77).
function seatOf(page: Page, name: string): Locator {
    return page.getByTestId('seat').filter({ has: page.getByTestId('seat-name').getByText(name, { exact: true }) });
}

// Le coin haut gauche de la tuile d'un joueur, en pixels depuis celui du plan, hors transformation (la tuile lâchée revient de son
// agrandissement de 4 % en 0,25 s).
async function placeOf(page: Page, name: string): Promise<{ x: number; y: number }> {
    return seatOf(page, name).evaluate((seat: HTMLElement) => ({ x: seat.offsetLeft, y: seat.offsetTop }));
}

// Saisit la tuile en son milieu à la souris, la déplace de (dx, dy) en plusieurs pas et la lâche.
async function dragBy(page: Page, seat: Locator, dx: number, dy: number): Promise<void> {
    const box = (await seat.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    await page.mouse.up();
}
