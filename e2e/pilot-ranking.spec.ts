import { expect, Locator, Page, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';
import { expectRows, rankingRows, sendRanking } from './ranking';

// Le classement permanent de la colonne de droite contre le vrai hub (US-ANG-008 CA-83 à CA-85, décision #312) : trois joueurs, une MCQ
// où Alice a juste, Bob faux et Chloé ne vote pas, le classement envoyé aux buzzers, puis une SPEED que Bob gagne, ce qui le fait passer
// devant Alice. Le temps des MCQ est le plus court du hub (5 s) : Chloé ne vote pas, la correction attend la fin du temps, et son temps
// cumulé est connu (le hub donne le temps limite entier à un joueur muet). La partie est abandonnée à la fin.
// Chaque étape cite les critères d'acceptation qu'elle prouve (US-ANG-* : l'application ; US-014 : le hub).
test('keeps the ranking beside the table from the first question to the broadcast to the buzzers', async ({ page }) => {
    const game = await createShortGame(5, ['Alice', 'Bob', 'Chloé']);
    const [alice, bob, chloe] = game.participants;
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby with the buzzers of Alice, Bob and Chloé', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02', '03']));
        });

        await test.step('US-ANG-008 CA-71, CA-83: the ranking is in the right column, above the sound panel', async () => {
            const column = page.locator('.right-col > *');
            expect(await column.evaluateAll(panels => panels.map(panel => panel.tagName.toLowerCase()))).toEqual(['app-ranking-panel', 'app-sound-panel']);
            await expect(page.getByTestId('ranking-title')).toHaveText('Classement');
            await expect(page.getByTestId('ranking-foot')).toHaveText('Scores mis à jour à la correction');
        });

        await test.step('US-ANG-008 CA-83, CA-84: before the first question, the participants in their order, without rank, at 0, « = »', async () => {
            await expect(page.getByTestId('ranking-meta')).toHaveText('avant la première question');
            await expectRows(page, [
                { rank: '—', name: alice, buzzer: '1', move: '=', score: '0 pts', time: null },
                { rank: '—', name: bob, buzzer: '2', move: '=', score: '0 pts', time: null },
                { rank: '—', name: chloe, buzzer: '3', move: '=', score: '0 pts', time: null },
            ]);
            await expect(liveIcons(page)).toHaveCount(0);
            await expect(page.getByTestId('show-ranking')).toHaveCount(0);
        });

        await test.step('US-ANG-008 CA-84: at the title of the MCQ, every line waits', async () => {
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            expect(await live(page)).toEqual(['hourglass wait', 'hourglass wait', 'hourglass wait']);
            await expect(page.getByTestId('ranking-meta')).toHaveText('avant la première question');
        });

        await test.step('US-ANG-008 CA-84: during the vote, a line shows who has answered, no score changes', async () => {
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            buzzers[0].answer(game.mcq.correctLetter);
            buzzers[1].answer(game.mcq.wrongLetter);
            await Promise.all([buzzers[0].waitFor('answer_received'), buzzers[1].waitFor('answer_received')]);
            await expect.poll(() => live(page)).toEqual(['check-circle-2 ok', 'check-circle-2 ok', 'hourglass wait']);
            await expect(page.getByTestId('ranking-score')).toHaveText(['0 pts', '0 pts', '0 pts']);
            await expect(page.getByTestId('show-ranking')).toHaveCount(0);
        });

        await test.step('US-ANG-008 CA-83, CA-84: once corrected, the ranking of the hub, the winner in green with « +P », the meta after the question', async () => {
            await expect(page.getByTestId('correct')).toBeEnabled({ timeout: 15_000 });
            await page.getByTestId('correct').click();
            await expect(page.getByTestId('ranking-meta')).toHaveText('après la question 1');
            await expectRows(page, [
                { rank: '1', name: alice, buzzer: '1', move: '=', score: `${game.mcq.points} pts` },
                { rank: '2', name: bob, buzzer: '2', move: '=', score: '0 pts' },
                { rank: '3', name: chloe, buzzer: '3', move: '=', score: '0 pts', time: '5,0 s' },
            ]);
            expect(await classesOf(rankingRows(page), 'won')).toEqual([true, false, false]);
            await expect(page.getByTestId('ranking-gain')).toHaveText([`+${game.mcq.points}`]);
            expect(await rankingRows(page).evaluateAll(rows => rows.map(row => row.getAttribute('data-podium')))).toEqual(['1', '2', '3']);
            await expect(liveIcons(page)).toHaveCount(0);
        });

        await test.step('US-ANG-008 CA-85, CA-36, US-014 CA-10: « Classement aux buzzers » sends the ranking, nothing opens, the ranking stays and flashes', async () => {
            await expect(page.getByTestId('show-ranking')).toHaveText('Classement aux buzzers');
            const names = await sendRanking(page, buzzers);
            expect(names).toEqual([alice, bob, chloe]);
            await expect(page.getByTestId('ranking-meta')).toHaveText('après la question 1');
            await expect(page.getByTestId('next-question')).toBeVisible();
        });

        await test.step('US-ANG-008 CA-84: the SPEED opens, every line is ready', async () => {
            await page.getByTestId('next-question').click();
            await page.getByTestId('trigger-title').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_open')));
            await expect.poll(() => live(page)).toEqual(['circle-dot ok', 'circle-dot ok', 'circle-dot ok']);
        });

        await test.step('US-ANG-008 CA-84: the buzz of Bob highlights his line with zap, the others are locked', async () => {
            buzzers[1].buzz();
            await buzzers[1].waitFor('buzz_accepted');
            await expect.poll(() => live(page)).toEqual(['lock wait', 'zap buzz', 'lock wait']);
            expect(await classesOf(rankingRows(page), 'hl')).toEqual([false, true, false]);
        });

        await test.step('US-ANG-008 CA-83, CA-84: Bob wins, he passes Alice: « ▲1 » for him, « ▼1 » for her, « = » for Chloé', async () => {
            await page.getByTestId('validate').click();
            await expect(page.getByTestId('ranking-meta')).toHaveText('après la question 2');
            await expectRows(page, [
                { rank: '1', name: bob, buzzer: '2', move: '▲1', score: `${game.speed.points} pts` },
                { rank: '2', name: alice, buzzer: '1', move: '▼1', score: `${game.mcq.points} pts` },
                { rank: '3', name: chloe, buzzer: '3', move: '=', score: '0 pts', time: '5,0 s' },
            ]);
            expect(await classesOf(rankingRows(page), 'won')).toEqual([true, false, false]);
            await expect(page.getByTestId('ranking-gain')).toHaveText([`+${game.speed.points}`]);
        });

        await test.step('US-ANG-008 CA-80: the buzzer of Chloé drops, her line carries wifi-off', async () => {
            buzzers[2].close();
            await expect.poll(() => live(page)).toEqual([null, null, 'wifi-off off']);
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

// CA-71, CA-83 : à 1440 × 900 (la fenêtre des tests), les dix lignes tiennent sans défilement, ni du classement ni de la page, et aucune
// ne descend sous la hauteur de son avatar (22 px, plancher de la décision #312).
test('fits ten lines of the ranking without scrolling, up to a corrected MCQ with the longest texts', async ({ page }) => {
    const names = ['Alice', 'Bob', 'Chloé', 'David', 'Emma', 'Farid', 'Gaëlle', 'Hugo', 'Inès', 'Jules'];
    // Le plus haut des états de la bande question (CA-73, CA-75) : une MCQ corrigée, un titre près du maximum du hub (239 caractères
    // avec le suffixe du passage, 250 au plus), quatre propositions au maximum (40 caractères) et la ligne de statistiques.
    const longTitle = 'Parmi les villes suivantes, laquelle est la capitale fédérale de l’Australie, choisie en 1908 comme compromis entre Sydney et '
        + 'Melbourne, deux rivales, et officiellement inaugurée en 1913 avant d’accueillir le Parlement en 1927 ?';
    const longChoices = [
        'Sydney, la plus grande ville du pays NSW',
        'Canberra, choisie en 1908 par compromis.',
        'Melbourne, capitale provisoire 1901-1927',
        'Brisbane, au nord-est dans le Queensland',
    ];
    const game = await createShortGame(20, ['Alice', 'Bob', ...names.slice(2)], longTitle, longChoices);
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby with ten buzzers', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']));
        });

        const moments: [string, () => Promise<void>][] = [
            ['before the first question', async () => undefined],
            ['during the vote of the MCQ', async () => {
                await page.getByTestId('trigger-title').click();
                await page.getByTestId('show-choices').click();
                await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            }],
            ['once the MCQ is corrected, with its statistics line', async () => {
                buzzers.forEach((buzzer, index) => buzzer.answer(index % 2 === 0 ? game.mcq.correctLetter : game.mcq.wrongLetter));
                await Promise.all(buzzers.map(buzzer => buzzer.waitFor('answer_received')));
                await page.getByTestId('correct').click();
                await expect(page.getByTestId('stats-line')).toBeVisible();
            }],
        ];
        for (const [moment, reach] of moments) {
            await test.step(`US-ANG-008 CA-71, CA-83: ten lines, all visible, none under 22 px, nothing scrolls, ${moment}`, async () => {
                await reach();
                await expect(rankingRows(page)).toHaveCount(10);
                for (let index = 0; index < 10; index++) {
                    await expect(rankingRows(page).nth(index)).toBeInViewport({ ratio: 1 });
                }
                const heights = await rankingRows(page).evaluateAll(rows => rows.map(row => row.getBoundingClientRect().height));
                expect(Math.min(...heights)).toBeGreaterThanOrEqual(22);
                const list = page.locator('.rank-list');
                expect(await list.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(0);
                expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
            });
        }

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

// Les icônes d'état en direct des lignes (CA-84).
function liveIcons(page: Page): Locator {
    return page.locator('[data-testid="ranking-live"] svg');
}

// L'icône d'état de chaque ligne, dans l'ordre : son nom Lucide et son ton, `null` sans icône.
function live(page: Page): Promise<(string | null)[]> {
    return page.getByTestId('ranking-live').evaluateAll(cells => cells.map(cell => {
        const icon = cell.querySelector('svg');
        const name = Array.from(icon?.classList ?? []).find(name => name.startsWith('lucide-'))?.slice('lucide-'.length);
        return icon === null ? null : `${name} ${cell.getAttribute('data-tone')}`;
    }));
}

function classesOf(rows: Locator, name: string): Promise<boolean[]> {
    return rows.evaluateAll((elements, className) => elements.map(element => element.classList.contains(className)), name);
}
