import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame, gameStatus } from './hub';
import { startGameWithBuzzers } from './lobby';
import { playMcqToCorrection } from './pilot';
import { expectRows, sendRanking } from './ranking';

// La reprise d'une partie ouverte contre le vrai hub (US-ANG-006 CA-6, US-ANG-008 CA-45, décisions #306 et #346) : la partie est démarrée
// depuis le lobby, la MCQ est jouée (Alice juste, Bob faux), le maître passe à la question suivante, puis recharge la page. Le
// rechargement reprend la partie au bon endroit (#346) ; « Voir » de la liste rouvre ensuite le pilotage de la partie en mémoire, la suite
// se joue jusqu'aux résultats, qui disent où la partie a été reprise. Chaque étape cite les critères d'acceptation qu'elle prouve.
test('resumes an open game after a reload and plays it to the final results', async ({ page }) => {
    const game = await createShortGame();
    const [alice, bob] = game.participants;
    const questionCount = 2 + game.fillerTitles.length;
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby, the MCQ is played, then the next question is asked for', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
            await playMcqToCorrection(page, buzzers, game.mcq.title, [game.mcq.correctLetter, game.mcq.wrongLetter]);
            await page.getByTestId('next-question').click();
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
            // Le hub ne répond pas à « Question suivante » (#135) : son statut dit qu'il l'a traitée avant le rechargement.
            await expect.poll(() => gameStatus(game.id)).toBe('OPEN');
        });

        await test.step('US-ANG-002 CA-6, decision #352: between two questions, the banner of the dashboard shows the next one', async () => {
            await page.getByTestId('nav-dashboard').click();
            await expect(page.getByTestId('active-game-progress')).toHaveText(`Question 2 / ${questionCount}`);
            await page.getByTestId('resume-piloting-button').click();
            await expect(page).toHaveURL(/\/pilot\/play$/);
        });

        await test.step('decision #346: a reload resumes the game by itself, the pilot screen stays', async () => {
            await page.reload();
            await expect(page).toHaveURL(/\/pilot\/play$/);
            await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
        });

        await test.step('US-ANG-002 CA-6, decision #352: the banner shows the same question after the reload', async () => {
            await page.getByTestId('nav-dashboard').click();
            await expect(page.getByTestId('active-game-progress')).toHaveText(`Question 2 / ${questionCount}`);
        });

        await test.step('US-ANG-006 CA-6: the open game offers "Voir" in the list, which opens the pilot screen of the game in memory', async () => {
            await page.getByTestId('nav-games').click();
            const row = page.getByTestId('game-row').filter({ hasText: game.quizName });
            await expect(row.getByTestId('game-status')).toHaveText('En cours');
            await row.getByTestId('game-view').click();
            await expect(page).toHaveURL(/\/pilot\/play$/);
        });

        await test.step('decision #306 (a): the game is resumed after its first question, not before it', async () => {
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
            await expect(page.getByTestId('show-ranking')).toBeVisible();
        });

        await test.step('US-ANG-008 CA-84, decision #312 A: the ranking shows the scores of the hub at the resume, without rank, time nor move', async () => {
            await expect(page.getByTestId('ranking-meta')).toHaveText('à la reprise de la partie');
            await expectRows(page, [
                { rank: '—', name: alice, buzzer: '1', move: '=', score: `${game.mcq.points} pts`, time: null },
                { rank: '—', name: bob, buzzer: '2', move: '=', score: '0 pts', time: null },
            ]);
        });

        await test.step('US-ANG-008 CA-85, decision #312 A: the ranking broadcast to the buzzers gives the ranks of the hub, after one question played', async () => {
            const names = await sendRanking(page, buzzers);
            expect(names).toEqual([alice, bob]);
            await expect(page.getByTestId('ranking-meta')).toHaveText('après la question 1');
            await expectRows(page, [
                { rank: '1', name: alice, buzzer: '1', move: '=', score: `${game.mcq.points} pts` },
                { rank: '2', name: bob, buzzer: '2', move: '=', score: '0 pts' },
            ]);
        });

        await test.step('US-ANG-008 CA-23, CA-51: the next question is the second one of the quiz, the SPEED', async () => {
            await page.getByTestId('trigger-title').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_open')));
            await expect(page.getByTestId('question-title')).toHaveText(game.speed.title);
            await expect(page.getByTestId('question-progress')).toContainText(`Question 2 / ${questionCount}`);
        });

        await test.step('US-ANG-008 CA-26, CA-28: the resumed buzzers play, Bob buzzes and the game master validates', async () => {
            buzzers[1].buzz();
            await buzzers[1].waitFor('buzz_accepted');
            await expect(page.getByTestId('current-buzzer')).toHaveText(bob);
            await page.getByTestId('validate').click();
            await expect(page.getByTestId('winner')).toHaveText(bob);
            await page.getByTestId('next-question').click();
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
        });

        await test.step('US-ANG-008 CA-8: the filler MCQs are played to their correction', async () => {
            for (const [index, title] of game.fillerTitles.entries()) {
                await playMcqToCorrection(page, buzzers, title, buzzers.map(() => game.mcq.wrongLetter));
                if (index < game.fillerTitles.length - 1) {
                    await page.getByTestId('next-question').click();
                }
            }
            await page.getByTestId('next-question').click();
            await expect(page).toHaveURL(/\/pilot\/results$/);
        });

        await test.step('US-ANG-008 CA-44: the podium keeps the points scored before the resume', async () => {
            await expect(page.getByTestId('podium-name')).toHaveText([bob, alice]);
            await expect(page.getByTestId('podium-score')).toHaveText([`${game.speed.points} pts`, `${game.mcq.points} pts`]);
        });

        await test.step('US-ANG-008 CA-45, decision #306: the detail starts at the resume and says so', async () => {
            await expect(page.getByTestId('detail-resumed')).toHaveText('Partie reprise à la question 2 : le détail des questions précédentes n\'est pas connu.');
            await expect(page.getByTestId('detail-row-title')).toHaveText([game.speed.title, ...game.fillerTitles]);
            await expect(page.getByTestId('detail-row-number').first()).toHaveText('Q2');
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
