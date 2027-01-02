import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { startGameWithBuzzers } from './lobby';
import { playMcqToCorrection } from './pilot';

// Un F5 du maître du jeu en pleine partie, contre le vrai hub (US-ANG-001 CA-17, décision #346, qui rouvre #182 et #191) : la page repart d'un état
// vide, le premier `game_state_sync` du hub porte la partie démarrée, l'écran la reprend à la question en cours en relisant celle-ci du quiz.
// Le sync porte aussi les votes reçus, le buzzeur et la correction (hub US-019 CA-55 à CA-57, décision #350) : rien de la question n'est perdu.
test('resumes a game in the middle of a question after a reload, and plays it on', async ({ page }) => {
    const game = await createShortGame();
    const [alice, bob] = game.participants;
    let buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the MCQ is open to the votes, Alice has voted', async () => {
            buzzers = await startGameWithBuzzers(page, game, ['01', '02']);
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            buzzers[0].answer(game.mcq.correctLetter);
            await buzzers[0].waitFor('answer_received');
        });

        await test.step('decision #346: a reload keeps the pilot screen, with the question and its choices read from the quiz', async () => {
            await page.reload();
            await expect(page).toHaveURL(/\/pilot\/play$/);
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            await expect(page.getByTestId('choice-text')).toHaveText(game.mcq.choices);
            await expect(page.getByTestId('chrono')).toBeVisible();
            await expect(page.getByTestId('show-choices')).toHaveCount(0);
        });

        await test.step('decision #350: the vote of Alice, received before the reload, is still counted', async () => {
            await expect(page.getByTestId('answer-count')).toHaveText('1 / 2 ont voté');
            await expect(page.getByTestId('correct')).toBeDisabled();
        });

        await test.step('the votes that came after the reload are counted, the master corrects the question', async () => {
            buzzers[1].answer(game.mcq.wrongLetter);
            await buzzers[1].waitFor('answer_received');
            await expect(page.getByTestId('answer-count')).toHaveText('2 / 2 ont voté');
            await expect(page.getByTestId('correct')).toBeEnabled();
            await page.getByTestId('correct').click();
            await expect(page.locator('[data-testid="choice"][data-state="correct"]')).toBeVisible();
        });

        await test.step('a second reload, on the corrected question, keeps the question and its correction, and offers the next one', async () => {
            await page.reload();
            await expect(page).toHaveURL(/\/pilot\/play$/);
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            await expect(page.getByTestId('choice-text')).toHaveText(game.mcq.choices);
            await expect(page.locator('[data-testid="choice"][data-state="correct"]')).toBeVisible();
            await expect(page.getByTestId('stats-line')).toContainText('1 / 2 justes');
            await page.getByTestId('next-question').click();
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
        });

        await test.step('a third reload, between two questions, resumes the game after the first question', async () => {
            await page.reload();
            await expect(page).toHaveURL(/\/pilot\/play$/);
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
            await expect(page.getByTestId('seat-name')).toHaveText([alice, bob]);
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id).catch((error: unknown) => console.error('Cleanup of the reload scenario failed:', error));
    }
});

// La même chose en SPEED (décision #350) : le maître recharge pendant qu'un buzzer tient la question, puis une fois la question close.
test('names the buzzer that holds a SPEED question, then its winner, after a reload', async ({ page }) => {
    const game = await createShortGame();
    const [alice, bob] = game.participants;
    let buzzers: FakeBuzzer[] = [];

    try {
        await test.step('Alice is invalidated on the SPEED question, Bob holds it', async () => {
            buzzers = await startGameWithBuzzers(page, game, ['01', '02']);
            await playMcqToCorrection(page, buzzers, game.mcq.title, [game.mcq.correctLetter, game.mcq.wrongLetter]);
            await page.getByTestId('next-question').click();
            await page.getByTestId('trigger-title').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_open')));
            buzzers[0].buzz();
            await expect(page.getByTestId('current-buzzer')).toHaveText(alice);
            await page.getByTestId('invalidate').click();
            await buzzers[1].waitFor('buzz_unlocked');
            buzzers[1].buzz();
            await expect(page.getByTestId('current-buzzer')).toHaveText(bob);
        });

        await test.step('a reload still names Bob, and Alice is still invalidated', async () => {
            await page.reload();
            await expect(page.getByTestId('question-title')).toHaveText(game.speed.title);
            await expect(page.getByTestId('current-buzzer')).toHaveText(bob);
            await expect(page.getByTestId('seat-status').filter({ hasText: 'Invalidé' })).toHaveCount(1);
        });

        await test.step('the master validates, a second reload still names the winner', async () => {
            await page.getByTestId('validate').click();
            await expect(page.getByTestId('winner')).toHaveText(bob);
            await page.reload();
            await expect(page.getByTestId('question-title')).toHaveText(game.speed.title);
            await expect(page.getByTestId('winner')).toHaveText(bob);
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id).catch((error: unknown) => console.error('Cleanup of the SPEED reload scenario failed:', error));
    }
});
