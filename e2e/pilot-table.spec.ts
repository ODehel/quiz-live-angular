import { expect, Locator, Page, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';

// La table vue de dessus contre le vrai hub (US-ANG-008 CA-77 à CA-80, CA-82 part disposition par défaut, décision #310) : trois joueurs,
// une MCQ où Alice a juste, Bob faux et Chloé ne vote pas, puis une SPEED où Alice est invalidée, le buzzer de Chloé tombe et revient, et Bob gagne.
// La partie est abandonnée après la SPEED, ce qui libère le hub. Chaque étape cite les critères d'acceptation qu'elle prouve.
// Le temps des MCQ est le plus court du hub (5 s) : Chloé ne vote pas, la correction attend la fin du temps.
test('shows the participants on the table and the state of each tile', async ({ page }) => {
    const game = await createShortGame(5, ['Alice', 'Bob', 'Chloé']);
    const [alice, bob, chloe] = game.participants;
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby with the buzzers of Alice, Bob and Chloé', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02', '03']));
        });

        await test.step('US-ANG-008 CA-71, CA-77, CA-82: the table shows one tile per participant on an oval, the first at the top, and no player strip', async () => {
            await expect(page.getByTestId('table-title')).toHaveText('Table · vue de dessus');
            await expect(page.getByTestId('seat-name')).toHaveText([alice, bob, chloe]);
            await expect(page.locator('app-player-list')).toHaveCount(0);
            const [first, second, third] = await Promise.all((await page.getByTestId('seat').all()).map(seat => seat.boundingBox()));
            const plan = await page.locator('.plan').boundingBox();
            // Angles −90°, 30° et 150° : la première en haut au milieu, la deuxième à droite plus bas, la troisième à gauche à la même hauteur.
            expect(Math.abs(first!.x + first!.width / 2 - (plan!.x + plan!.width / 2))).toBeLessThan(2);
            expect(second!.x).toBeGreaterThan(first!.x);
            expect(third!.x).toBeLessThan(first!.x);
            expect(second!.y).toBeGreaterThan(first!.y);
            expect(Math.abs(second!.y - third!.y)).toBeLessThan(2);
        });

        await test.step('US-ANG-008 CA-77, #310 point 3: between two questions, neutral tiles without a status line nor a counter', async () => {
            await expect(page.getByTestId('seat-status')).toHaveCount(0);
            await expect(page.getByTestId('table-meta')).toHaveCount(0);
        });

        await test.step('US-ANG-008 CA-78, #310 point 3: at the title of the MCQ, every tile waits, without a counter', async () => {
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            await expect(page.getByTestId('seat-status')).toHaveText(['En attente', 'En attente', 'En attente']);
            await expect(page.getByTestId('table-meta')).toHaveCount(0);
            await expect(legend(page)).toHaveText(['en attente']);
        });

        await test.step('US-ANG-008 CA-77, CA-78: a vote lights the tile with its letter and its time, the counter follows', async () => {
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            await expect(page.getByTestId('table-meta')).toHaveText('0 / 3 ont voté');
            buzzers[0].answer(game.mcq.correctLetter);
            buzzers[1].answer(game.mcq.wrongLetter);
            await Promise.all([buzzers[0].waitFor('answer_received'), buzzers[1].waitFor('answer_received')]);
            await expect(page.getByTestId('table-meta')).toHaveText('2 / 3 ont voté');
            await expect(seatOf(page, alice)).toHaveAttribute('data-kind', 'voted');
            await expect(seatOf(page, alice).getByTestId('seat-badge')).toHaveText(game.mcq.correctLetter);
            await expect(seatOf(page, alice).getByTestId('seat-status')).toHaveText(/^\d+,\d s$/);
            await expect(seatOf(page, bob).getByTestId('seat-badge')).toHaveText(game.mcq.wrongLetter);
            await expect(seatOf(page, chloe).getByTestId('seat-status')).toHaveText('En attente');
            await expect(legend(page)).toHaveText(['a voté (lettre + temps)', 'en attente']);
        });

        await test.step('US-ANG-008 CA-77, CA-78: once corrected, right, wrong and no vote, and their counter', async () => {
            // Chloé ne vote pas : « Corriger » s'active à la fin du temps (CA-15).
            await expect(page.getByTestId('correct')).toBeEnabled({ timeout: 15_000 });
            await page.getByTestId('correct').click();
            await expect(page.getByTestId('table-meta')).toHaveText('1 justes · 1 faux · 1 sans vote');
            expect(await kinds(page)).toEqual(['correct', 'wrong', 'novote']);
            await expect(seatOf(page, alice).getByTestId('seat-status')).toHaveText(new RegExp(`^\\+${game.mcq.points} pts · \\d+,\\d s$`));
            await expect(seatOf(page, bob).getByTestId('seat-status')).toHaveText(/^0 pt · \d+,\d s$/);
            await expect(seatOf(page, chloe).getByTestId('seat-status')).toHaveText('Pas voté');
            await expect(legend(page)).toHaveText(['juste', 'faux', 'pas voté']);
        });

        await test.step('US-ANG-008 CA-77, CA-79: the SPEED opens with every tile ready', async () => {
            await page.getByTestId('next-question').click();
            await page.getByTestId('trigger-title').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_open')));
            await expect(page.getByTestId('seat-status')).toHaveText(['Prêt', 'Prêt', 'Prêt']);
            await expect(page.getByTestId('table-meta')).toHaveText('3 / 3 prêts');
            await expect(legend(page)).toHaveText(['prêt']);
        });

        await test.step('US-ANG-008 CA-80: the buzzer of Chloé drops, her tile keeps its place, dashed, « Déconnecté »', async () => {
            const before = await seatOf(page, chloe).boundingBox();
            buzzers[2].close();
            await expect(seatOf(page, chloe)).toHaveAttribute('data-kind', 'offline');
            await expect(seatOf(page, chloe).getByTestId('seat-status')).toHaveText('Déconnecté');
            await expect(seatOf(page, chloe).locator('svg')).toHaveCount(1);
            expect(await seatOf(page, chloe).evaluate(seat => getComputedStyle(seat).borderStyle)).toBe('dashed');
            expect(await seatOf(page, chloe).boundingBox()).toEqual(before);
            await expect(page.getByTestId('table-meta')).toHaveText('2 / 2 prêts');
            await expect(legend(page)).toHaveText(['prêt', 'déconnecté']);
        });

        await test.step('US-ANG-008 CA-80: back, the tile of Chloé is ready again', async () => {
            buzzers[2] = await FakeBuzzer.connect('03');
            await buzzers[2].waitFor('question_open');
            await expect(seatOf(page, chloe).getByTestId('seat-status')).toHaveText('Prêt');
            await expect(page.getByTestId('table-meta')).toHaveText('3 / 3 prêts');
        });

        await test.step('US-ANG-008 CA-79: the buzz of Alice puts her forward at her place, the others locked', async () => {
            buzzers[0].buzz();
            await buzzers[0].waitFor('buzz_accepted');
            await expect(seatOf(page, alice)).toHaveAttribute('data-kind', 'buzzed');
            await expect(seatOf(page, alice).getByTestId('seat-flag')).toHaveText('A buzzé');
            // Alice a gagné la MCQ : première du dernier classement, avec ses points.
            await expect(seatOf(page, alice).getByTestId('seat-score')).toHaveText(`#1 · Score ${game.mcq.points} pts`);
            await expect(seatOf(page, alice).getByTestId('seat-gain')).toHaveText(`Gain potentiel +${game.speed.points} pts`);
            await expect(page.getByTestId('table-meta')).toHaveText(`${alice} a la main · 2 bloqués`);
            await expect(seatOf(page, bob).getByTestId('seat-status')).toHaveText('Bloqué');
            await expect(legend(page)).toHaveText(['a buzzé', 'bloqué']);
        });

        await test.step('US-ANG-008 CA-79, #310 point 4: Alice invalidated stays « Invalidé » once the question is open again, and is not ready', async () => {
            await page.getByTestId('invalidate').click();
            await expect(seatOf(page, alice).getByTestId('seat-status')).toHaveText('Invalidé');
            await expect(seatOf(page, bob).getByTestId('seat-status')).toHaveText('Prêt');
            await expect(page.getByTestId('table-meta')).toHaveText('2 / 3 prêts');
        });

        await test.step('US-ANG-008 CA-79, #310 point 4: the buzz of Bob, Alice still « Invalidé », Chloé locked', async () => {
            await buzzers[1].waitFor('buzz_unlocked');
            buzzers[1].buzz();
            await buzzers[1].waitFor('buzz_accepted');
            expect(await kindsWhenBuzzed(page)).toEqual(['invalidated', 'buzzed', 'locked']);
            await expect(page.getByTestId('table-meta')).toHaveText(`${bob} a la main · 1 bloqués`);
            await expect(legend(page)).toHaveText(['a buzzé', 'bloqué', 'invalidé']);
        });

        await test.step('US-ANG-008 CA-79, #310 point 3: Bob wins, his tile has his points, the counter names him', async () => {
            await page.getByTestId('validate').click();
            await expect(seatOf(page, bob)).toHaveAttribute('data-kind', 'won');
            await expect(seatOf(page, bob).getByTestId('seat-status')).toHaveText(`+${game.speed.points} pts`);
            expect(await kinds(page)).toEqual(['neutral', 'won', 'neutral']);
            await expect(page.getByTestId('table-meta')).toHaveText(`Gagnant : ${bob}`);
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

// La tuile d'un joueur sur la table (US-ANG-008 CA-77).
function seatOf(page: Page, name: string): Locator {
    return page.getByTestId('seat').filter({ has: page.getByTestId('seat-name').getByText(name, { exact: true }) });
}

function legend(page: Page): Locator {
    return page.getByTestId('legend-item');
}

// L'état de chaque tuile, dans l'ordre des participants.
function kinds(page: Page): Promise<(string | null)[]> {
    return page.getByTestId('seat').evaluateAll(seats => seats.map(seat => seat.getAttribute('data-kind')));
}

// L'état de chaque tuile une fois le buzz affiché à l'écran.
async function kindsWhenBuzzed(page: Page): Promise<(string | null)[]> {
    await expect(page.locator('[data-testid="seat"][data-kind="buzzed"]')).toHaveCount(1);
    return kinds(page);
}
