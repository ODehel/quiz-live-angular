import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';
import { playMcqToCorrection, playSpeedToWinner } from './pilot';

// Les résultats d'une partie terminée, relus du vrai hub depuis la liste des parties (`/games/:id/results`), jamais depuis la mémoire
// de l'application : la partie est jouée, puis la liste est rouverte par une navigation complète (la mémoire est perdue) avant « Voir ».
// Alice trouve la MCQ (+30), Bob est faux, Bob gagne la SPEED (+40), les MCQ de remplissage sont fausses pour les deux : Bob 40 pts, Alice 30 pts.
// Chaque étape cite les critères d'acceptation qu'elle prouve.
test('shows the results of a completed game read back from the hub', async ({ page }) => {
    // Dix questions jouées avant de lire les résultats : la marge du délai par défaut (30 s) serait trop mince sur un runner lent.
    test.setTimeout(90_000);
    const game = await createShortGame();
    const [alice, bob] = game.participants;
    const buzzers: FakeBuzzer[] = [];
    const fillers = game.fillerTitles;

    try {
        await test.step('the game is played to its end', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
            await playMcqToCorrection(page, buzzers, game.mcq.title, [game.mcq.correctLetter, game.mcq.wrongLetter]);
            await playSpeedToWinner(page, buzzers, { buzzerIndex: 1, name: bob });
            for (const [index, title] of fillers.entries()) {
                await playMcqToCorrection(page, buzzers, title, [game.mcq.wrongLetter, game.mcq.wrongLetter]);
                if (index < fillers.length - 1) {
                    await page.getByTestId('next-question').click();
                }
            }
            await page.getByTestId('next-question').click();
            await expect(page).toHaveURL(/\/pilot\/results$/);
        });

        await test.step('US-ANG-006 CA-4: "Voir" on the completed game opens its results', async () => {
            // Une navigation complète vide la mémoire de l'application : la liste relit le hub.
            await page.goto('/games');
            const row = page.getByTestId('game-row').filter({ hasText: game.quizName });
            await expect(row.getByTestId('game-status')).toHaveText('Terminée');
            await row.getByTestId('game-view').click();
            await expect(page).toHaveURL(new RegExp(`/games/${game.id}/results$`));
        });

        const expectResults = async () => {
            await test.step('US-ANG-008 CA-43, CA-44: the podium and the full ranking come from the hub, Bob first', async () => {
                await expect(page.getByTestId('results-error')).toHaveCount(0);
                await expect(page.getByTestId('podium-name')).toHaveText([bob, alice]);
                await expect(page.getByTestId('podium-score')).toHaveText([`${game.speed.points} pts`, `${game.mcq.points} pts`]);
                await expect(page.getByTestId('ranking-name')).toHaveText([bob, alice]);
                await expect(page.getByTestId('ranking-score')).toHaveText([`${game.speed.points} pts`, `${game.mcq.points} pts`]);
                await expect(page.getByTestId('ranking-time').first()).toHaveText(/^\d+,\d s$/);
            });

            await test.step('US-ANG-008 CA-43, CA-45: one detail row per question, with its title and type read from the questions', async () => {
                await expect(page.getByTestId('detail-row-number')).toHaveText(Array.from({ length: 2 + fillers.length }, (_, index) => `Q${index + 1}`));
                await expect(page.getByTestId('detail-row-title')).toHaveText([game.mcq.title, game.speed.title, ...fillers]);
                await expect(page.getByTestId('detail-row-type')).toHaveText(['MCQ', 'SPEED', ...fillers.map(() => 'MCQ')]);
                await expect(page.getByTestId('detail-column')).toHaveText([bob, alice]);
            });

            await test.step('US-ANG-008 CA-45: the cells follow the ranking order, in points and tone', async () => {
                const rows = page.getByTestId('detail-row');
                const cells = (index: number) => rows.nth(index).getByTestId('detail-cell');
                // Colonnes : Bob puis Alice. MCQ : juste en vert, fausse en rouge ; SPEED : le gagnant en vert, l'autre en gris.
                await expect(cells(0)).toHaveText(['0', `+${game.mcq.points}`]);
                await expect(cells(0).nth(0)).toHaveAttribute('data-tone', 'danger');
                await expect(cells(0).nth(1)).toHaveAttribute('data-tone', 'success');
                await expect(cells(1)).toHaveText([`+${game.speed.points}`, '0']);
                await expect(cells(1).nth(0)).toHaveAttribute('data-tone', 'success');
                await expect(cells(1).nth(1)).toHaveAttribute('data-tone', 'neutral');
                await expect(cells(2)).toHaveText(['0', '0']);
                await expect(cells(2).nth(0)).toHaveAttribute('data-tone', 'danger');
                await expect(cells(2).nth(1)).toHaveAttribute('data-tone', 'danger');
                await expect(page.getByTestId('detail-resumed')).toHaveCount(0);
            });
        };

        await expectResults();

        await test.step('US-ANG-008 CA-43: a reload reopens the same results, the route has no guard', async () => {
            await page.reload();
            await expect(page).toHaveURL(new RegExp(`/games/${game.id}/results$`));
            await expectResults();
        });

        await test.step('US-ANG-004 CA-11: deleting the quiz announces that the finished games keep their results', async () => {
            await page.goto('/content/quizzes');
            await page.getByTestId('quiz-search').fill(game.quizName);
            const card = page.getByTestId('quiz-card').filter({ hasText: game.quizName });
            await expect(page.getByTestId('quiz-card')).toHaveCount(1);
            await card.getByTestId('quiz-delete').click();
            await expect(page.getByTestId('message')).toHaveText(
                `Le quiz « ${game.quizName} » sera supprimé. Les parties déjà terminées gardent leurs résultats.`);
            await page.getByTestId('confirm').click();
            await expect(card).toHaveCount(0);
        });

        await test.step('US-ANG-002 CA-13: the dashboard still names the deleted quiz', async () => {
            await page.goto('/dashboard');
            await expect(page.getByTestId('latest-game-quiz').first()).toHaveText(game.quizName);
        });

        await test.step('US-ANG-006 CA-2, CA-4: the list still names the deleted quiz, and "Voir" still opens the results', async () => {
            await page.goto('/games');
            await page.getByTestId('game-row').filter({ hasText: game.quizName }).getByTestId('game-view').click();
            await expect(page).toHaveURL(new RegExp(`/games/${game.id}/results$`));
            await expectResults();
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
