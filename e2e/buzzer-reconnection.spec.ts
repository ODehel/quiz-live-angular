import { expect, Page, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { connectInSeatOrder } from './lobby';

// Un buzzer qui tombe puis revient en pleine question, contre le vrai hub : sur la MCQ ouverte (Alice), puis sur la SPEED
// ouverte (Bob). L'application suit la connexion de chaque joueur (compteurs, carte du bandeau) et le faux buzzer revenu lit
// le rejeu de la question par le hub avant de jouer. La partie est abandonnée après la SPEED, ce qui libère le hub.
// Chaque étape cite les critères d'acceptation qu'elle prouve (US-ANG-* : l'application ; US-019 : le hub).
test('follows a buzzer that drops and comes back in the middle of a question', async ({ page }) => {
    const game = await createShortGame();
    const [alice, bob] = game.participants;
    // Rang de connexion = rang du participant (US-ANG-007 CA-9) : 01 est Alice, 02 est Bob.
    const buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the game is started from its lobby with the buzzers of Alice and Bob', async () => {
            await page.goto('/games');
            await page.getByTestId('game-row').filter({ hasText: game.quizName }).getByTestId('game-view').click();
            await expect(page).toHaveURL(/\/pilot\/lobby$/);
            buzzers.push(...await connectInSeatOrder(page, game, ['01', '02']));
            await page.getByTestId('start-game').click();
            await expect(page).toHaveURL(/\/pilot\/play$/);
        });

        await test.step('the MCQ is open with its choices, nobody has voted yet', async () => {
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            await expect(page.getByTestId('answer-count')).toHaveText('0 / 2 ont voté');
        });

        await test.step('US-ANG-008 CA-13, CA-59: the buzzer of Alice drops, only Bob is still awaited', async () => {
            buzzers[0].close();
            await expect(page.getByTestId('answer-count')).toHaveText('0 / 1 ont voté');
            await expect(page.getByTestId('pending-player')).toHaveText([initialOf(bob)]);
        });

        await test.step('US-019 CA-27, CA-30: back, the buzzer of Alice is told the game, then the question title and its choices', async () => {
            buzzers[0] = await FakeBuzzer.connect('01');
            const choices = await buzzers[0].waitFor('question_choices');
            expect(buzzers[0].receivedTypes()).toEqual(['auth_success', 'game_resumed', 'question_title', 'question_choices']);
            expect(await buzzers[0].waitFor('question_title')).toMatchObject({ question_type: 'MCQ', title: game.mcq.title });
            expect(choices).toMatchObject({ choices: game.mcq.choices });
        });

        await test.step('US-ANG-008 CA-13, CA-59: Alice is awaited again', async () => {
            await expect(page.getByTestId('answer-count')).toHaveText('0 / 2 ont voté');
            await expect(page.getByTestId('pending-player')).toHaveText([initialOf(alice), initialOf(bob)]);
        });

        await test.step('US-ANG-008 CA-13, CA-14: the vote of Alice counts, then the one of Bob, then "Corriger" is enabled', async () => {
            const [first, second] = buzzers;
            first.answer(game.mcq.correctLetter);
            await first.waitFor('answer_received');
            await expect(page.getByTestId('answer-count')).toHaveText('1 / 2 ont voté');
            await expect(page.getByTestId('pending-player')).toHaveText([initialOf(bob)]);
            second.answer(game.mcq.wrongLetter);
            await second.waitFor('answer_received');
            await expect(page.getByTestId('answer-count')).toHaveText('2 / 2 ont voté');
            await expect(page.getByTestId('correct')).toBeEnabled();
        });

        await test.step('the MCQ is corrected, then the SPEED is open with both players ready', async () => {
            await page.getByTestId('correct').click();
            await expect(page.getByTestId('correct-banner')).toBeVisible();
            await page.getByTestId('next-question').click();
            await page.getByTestId('trigger-title').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_open')));
            await expect(page.getByTestId('question-title')).toHaveText(game.speed.title);
            await expect(page.getByTestId('players-counter')).toHaveText('2 / 2 armés');
        });

        await test.step('US-ANG-008 CA-64, CA-65: the buzzer of Bob drops, his card shows « — » and one player is armed', async () => {
            buzzers[1].close();
            await expect(page.getByTestId('players-counter')).toHaveText('1 / 1 armés');
            await expect(statusOf(page, bob)).toHaveText('—');
            await expect(statusOf(page, alice)).toHaveText('Prêt');
        });

        await test.step('US-019 CA-27, CA-31: back, the buzzer of Bob is told the game, then the open SPEED question', async () => {
            buzzers[1] = await FakeBuzzer.connect('02');
            const open = await buzzers[1].waitFor('question_open');
            expect(buzzers[1].receivedTypes()).toEqual(['auth_success', 'game_resumed', 'question_open']);
            expect(open).toMatchObject({ question_type: 'SPEED', title: game.speed.title });
        });

        await test.step('US-ANG-008 CA-64, CA-65: Bob is ready again, both players are armed', async () => {
            await expect(statusOf(page, bob)).toHaveText('Prêt');
            await expect(page.getByTestId('players-counter')).toHaveText('2 / 2 armés');
        });

        await test.step('US-ANG-008 CA-26: the buzz of Bob is shown with the decision buttons', async () => {
            buzzers[1].buzz();
            await buzzers[1].waitFor('buzz_accepted');
            await expect(page.getByTestId('current-buzzer')).toHaveText(bob);
            await expect(page.getByTestId('validate')).toBeEnabled();
            await expect(page.getByTestId('invalidate')).toBeEnabled();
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

// Le statut de la carte du bandeau d'un joueur (US-ANG-008 CA-64).
function statusOf(page: Page, name: string) {
    return page.getByTestId('player-row').filter({ has: page.getByTestId('player-name').getByText(name, { exact: true }) }).getByTestId('player-status');
}

function initialOf(name: string): string {
    return name.charAt(0);
}
