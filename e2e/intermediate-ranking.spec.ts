import { expect, Locator, Page, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';
import { playMcqToCorrection } from './pilot';

// Le classement intermédiaire demandé deux fois dans une partie courte contre le vrai hub, puis une troisième pour la dernière
// fermeture : après la MCQ corrigée (Alice juste, Bob faux), puis après la SPEED (Bob buzze et est validé). Chaque ouverture est
// aussi reçue par les deux faux buzzers, et l'ordre de l'écran est celui du message du hub. La partie est abandonnée à la fin.
// Chaque étape cite les critères d'acceptation qu'elle prouve (US-ANG-* : l'application ; US-014 : le hub).
test('shows the intermediate ranking twice in a game and closes it three ways', async ({ page }) => {
    const game = await createShortGame();
    const [alice, bob] = game.participants;
    const questionCount = 2 + game.fillerTitles.length;
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby with the buzzers of Alice and Bob', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
        });

        await test.step('US-ANG-008 CA-35: no ranking button before the first question', async () => {
            await expect(page.getByTestId('trigger-title')).toHaveText('Lancer la première question');
            await expect(page.getByTestId('show-ranking')).toHaveCount(0);
        });

        await test.step('US-ANG-008 CA-35: no ranking button while the MCQ is open, the button once it is corrected', async () => {
            await playMcqToCorrection(page, buzzers, game.mcq.title, [game.mcq.correctLetter, game.mcq.wrongLetter], async () => {
                await expect(page.getByTestId('answer-count')).toBeVisible();
                await expect(page.getByTestId('show-ranking')).toHaveCount(0);
            });
            await expect(page.getByTestId('show-ranking')).toBeVisible();
        });

        await test.step('US-ANG-008 CA-36, CA-37, US-014 CA-10, CA-6: the first ranking opens full screen and both buzzers receive it', async () => {
            const names = await showRanking(page, buzzers);
            expect(names).toEqual([alice, bob]);
            await expect(page.getByTestId('ranking-title')).toHaveText('Classement intermédiaire');
        });

        await test.step('US-ANG-008 CA-38, CA-70: the first ranking shows the quiz, the progress, then Alice with her points and Bob with none', async () => {
            await expect(page.getByTestId('ranking-quiz')).toHaveText(game.quizName);
            await expect(page.getByTestId('ranking-headline')).toHaveText(`Voici où en sont les ${game.participants.length} joueurs`);
            await expect(page.getByTestId('ranking-played')).toHaveText(`Après 1 question sur ${questionCount}`);
            await expect(page.getByTestId('ranking-remaining')).toHaveText(`${questionCount - 1} questions restantes`);
            await expect(page.getByTestId('ranking-question-head')).toHaveText('Q.1');
            await expectRows(page.getByTestId('ranking-row'), [
                { rank: '1', name: alice, buzzer: '1', delta: `+${game.mcq.points}`, score: `${game.mcq.points}` },
                { rank: '2', name: bob, buzzer: '2', delta: '—', score: '0' },
            ]);
        });

        await test.step('US-ANG-008 CA-39: the Escape key closes the ranking, the piloting is back', async () => {
            await page.keyboard.press('Escape');
            await expect(page.getByTestId('ranking-title')).toHaveCount(0);
            await expect(page.getByTestId('show-ranking')).toBeVisible();
            await expect(page.getByTestId('next-question')).toBeVisible();
        });

        await test.step('US-ANG-008 CA-26, CA-28: the SPEED is played, Bob buzzes and the game master validates', async () => {
            const [first, second] = buzzers;
            await page.getByTestId('next-question').click();
            await page.getByTestId('trigger-title').click();
            await Promise.all([first.waitFor('question_open'), second.waitFor('question_open')]);
            second.buzz();
            await second.waitFor('buzz_accepted');
            await expect(page.getByTestId('current-buzzer')).toHaveText(bob);
            await page.getByTestId('validate').click();
            await expect(page.getByTestId('winner')).toHaveText(bob);
            await page.getByTestId('next-question').click();
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
        });

        await test.step('US-ANG-008 CA-35, CA-37, CA-38, CA-70, US-014 CA-6: the second ranking, after two questions, puts Bob ahead', async () => {
            await expect(page.getByTestId('show-ranking')).toBeVisible();
            const names = await showRanking(page, buzzers);
            expect(names).toEqual([bob, alice]);
            await expect(page.getByTestId('ranking-played')).toHaveText(`Après 2 questions sur ${questionCount}`);
            await expect(page.getByTestId('ranking-remaining')).toHaveText(`${questionCount - 2} questions restantes`);
            await expect(page.getByTestId('ranking-question-head')).toHaveText('Q.2');
            await expectRows(page.getByTestId('ranking-row'), [
                { rank: '1', name: bob, buzzer: '2', delta: `+${game.speed.points}`, score: `${game.speed.points}` },
                { rank: '2', name: alice, buzzer: '1', delta: '—', score: `${game.mcq.points}` },
            ]);
        });

        await test.step('US-ANG-008 CA-39: "Retour au pilotage" closes the ranking, the next question can be triggered', async () => {
            await page.getByTestId('back-to-piloting').click();
            await expect(page.getByTestId('ranking-title')).toHaveCount(0);
            await expect(page.getByTestId('trigger-title')).toBeVisible();
        });

        await test.step('US-ANG-008 CA-39: the "Fermer" button of the bar closes the ranking', async () => {
            await showRanking(page, buzzers);
            await page.getByTestId('close').click();
            await expect(page.getByTestId('ranking-title')).toHaveCount(0);
            await expect(page.getByTestId('show-ranking')).toBeVisible();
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

interface ExpectedRow {
    rank: string;
    name: string;
    // Le `data-buzzer` de l'avatar : l'ordre du participant (US-ANG-008 CA-70).
    buzzer: string;
    delta: string;
    score: string;
}

// Le clic sur « Afficher le classement » : les deux buzzers reçoivent `intermediate_ranking` (US-014 CA-10) et l'écran s'ouvre.
// L'ordre de l'écran est celui du message du hub, lu ici une fois pour toutes les ouvertures. Rend les noms dans cet ordre.
async function showRanking(page: Page, buzzers: FakeBuzzer[]): Promise<string[]> {
    await page.getByTestId('show-ranking').click();
    const messages = await Promise.all(buzzers.map(buzzer => buzzer.waitFor('intermediate_ranking')));
    await expect(page.getByTestId('ranking-title')).toBeVisible();
    const [names, ...others] = messages.map(message => (message['ranking'] as { participant_name: string }[]).map(entry => entry.participant_name));
    others.forEach(other => expect(other).toEqual(names));
    await expect(page.getByTestId('ranking-name')).toHaveText(names);
    return names;
}

// Les lignes du classement à l'écran, dans l'ordre. Le temps cumulé n'est pas lu en valeur (il dépend de la vitesse du test) :
// seulement renseigné.
async function expectRows(rows: Locator, expected: ExpectedRow[]): Promise<void> {
    await expect(rows).toHaveCount(expected.length);
    for (const [index, row] of expected.entries()) {
        const line = rows.nth(index);
        await expect(line.getByTestId('ranking-rank')).toHaveText(row.rank);
        await expect(line.getByTestId('ranking-name')).toHaveText(row.name);
        await expect(line.getByTestId('ranking-avatar')).toHaveAttribute('data-buzzer', row.buzzer);
        await expect(line.getByTestId('ranking-delta')).toHaveText(row.delta);
        await expect(line.getByTestId('ranking-score')).toHaveText(row.score);
        await expect(line.getByTestId('ranking-time')).toHaveText(/\S/);
    }
}
