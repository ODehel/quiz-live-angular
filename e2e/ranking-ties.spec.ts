import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';
import { playMcqToCorrection } from './pilot';
import { expectRows, showRanking } from './ranking';

// Les classements où le score ne départage pas les joueurs, contre le vrai hub. Un joueur qui ne répond pas reçoit le temps
// limite entier de la question (5 s ici, le minimum du hub) et une SPEED sans gagnant n'ajoute aucun temps : les temps de ces
// classements sont donc connus à la dixième de seconde, sans dépendre de la vitesse du test. Personne ne vote à la 1re question
// ni Alice à la 3e : le maître attend la fin du temps pour corriger. Aux autres, les deux joueurs votent faux et la correction
// est immédiate (tous ont répondu).
// Chaque étape cite les critères d'acceptation qu'elle prouve (US-ANG-* : l'application ; US-014 : le hub).
// Le temps de chaque MCQ du quiz, en secondes.
const TIME_LIMIT = 5;

test('ranks players with the same score by their total time and shows the singular before the last question', async ({ page }) => {
    // Neuf questions dont deux attendent la fin de leur temps : la marge du délai par défaut (30 s) serait trop mince sur un runner lent.
    test.setTimeout(90_000);
    const game = await createShortGame(TIME_LIMIT);
    const [alice, bob] = game.participants;
    const questionCount = 2 + game.fillerTitles.length;
    const buzzers: FakeBuzzer[] = [];
    // Les messages que la page envoie au hub, dans l'ordre (la socket de l'application, pas celles des faux buzzers).
    const sent: string[] = [];
    page.on('websocket', socket => socket.on('framesent', ({ payload }) => sent.push(String(payload))));
    const rankingRequests = () => sent.filter(payload => JSON.parse(payload).type === 'trigger_intermediate_ranking');
    // La question de remplissage de ce rang (la 3e du quiz et les suivantes) jouée jusqu'à sa correction ; une lettre absente :
    // ce joueur ne vote pas.
    const playFiller = async (position: number, letters: (string | undefined)[]) => {
        await page.getByTestId('next-question').click();
        await playMcqToCorrection(page, buzzers, game.fillerTitles[position - 3], letters);
    };

    try {
        await test.step('the game is started from its lobby with the buzzers of Alice and Bob', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
        });

        await test.step('nobody votes on the MCQ, the game master corrects it', async () => {
            await playMcqToCorrection(page, buzzers, game.mcq.title, [undefined, undefined]);
        });

        await test.step('US-014 CA-6, US-ANG-008 CA-36, CA-70: same score and same time, both players are first, the click sends one request', async () => {
            const names = await showRanking(page, buzzers);
            expect(names).toEqual([alice, bob]);
            expect(rankingRequests().map(payload => JSON.parse(payload))).toEqual([{ type: 'trigger_intermediate_ranking' }]);
            await expectRows(page.getByTestId('ranking-row'), [
                { rank: '1', name: alice, buzzer: '1', delta: '—', score: '0', time: '5,0 s' },
                { rank: '1', name: bob, buzzer: '2', delta: '—', score: '0', time: '5,0 s' },
            ]);
            await page.keyboard.press('Escape');
            await expect(page.getByTestId('ranking-title')).toHaveCount(0);
        });

        await test.step('the SPEED is played: both buzz, both are invalidated, nobody wins and no time is added', async () => {
            const [first, second] = buzzers;
            await page.getByTestId('next-question').click();
            await page.getByTestId('trigger-title').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_open')));
            second.buzz();
            await second.waitFor('buzz_accepted');
            await expect(page.getByTestId('current-buzzer')).toHaveText(bob);
            await page.getByTestId('invalidate').click();
            await first.waitFor('buzz_unlocked');
            first.buzz();
            await first.waitFor('buzz_accepted');
            await expect(page.getByTestId('current-buzzer')).toHaveText(alice);
            await page.getByTestId('invalidate').click();
            await expect(page.getByTestId('footer-summary').filter({ hasText: 'Aucun gagnant' })).toBeVisible();
        });

        await test.step('Bob votes wrong on the 3rd question, Alice does not vote', async () => {
            await playFiller(3, [undefined, game.mcq.wrongLetter]);
        });

        await test.step('US-014 CA-6: same score, the shorter total time of Bob puts him ahead of Alice', async () => {
            const names = await showRanking(page, buzzers);
            expect(names).toEqual([bob, alice]);
            expect(rankingRequests()).toHaveLength(2);
            await expectRows(page.getByTestId('ranking-row'), [
                { rank: '1', name: bob, buzzer: '2', delta: '—', score: '0' },
                { rank: '2', name: alice, buzzer: '1', delta: '—', score: '0', time: '10,0 s' },
            ]);
            // Le temps de Bob : le sien (moins de 5 s), ajouté aux 5 s de la 1re question.
            const bobTime = Number.parseFloat((await page.getByTestId('ranking-time').first().innerText()).replace(',', '.'));
            expect(bobTime).toBeGreaterThanOrEqual(5);
            expect(bobTime).toBeLessThan(10);
            await page.getByTestId('close').click();
            await expect(page.getByTestId('ranking-title')).toHaveCount(0);
        });

        await test.step('the questions 4 to 9 are answered wrong by both players', async () => {
            for (let position = 4; position <= questionCount - 1; position++) {
                await playFiller(position, [game.mcq.wrongLetter, game.mcq.wrongLetter]);
            }
        });

        await test.step('US-ANG-008 CA-38: before the last question, the ranking says "1 question restante"', async () => {
            await showRanking(page, buzzers);
            expect(rankingRequests()).toHaveLength(3);
            await expect(page.getByTestId('ranking-played')).toHaveText(`Après ${questionCount - 1} questions sur ${questionCount}`);
            await expect(page.getByTestId('ranking-remaining')).toHaveText('1 question restante');
            await expect(page.getByTestId('ranking-question-head')).toHaveText(`Q.${questionCount - 1}`);
            expect(buzzers[0].receivedTypes().filter(type => type === 'intermediate_ranking')).toHaveLength(3);
            await page.getByTestId('close').click();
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
