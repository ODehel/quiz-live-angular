import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame } from './hub';
import { HeldCommand, HubSocketProxy } from './hub-socket';
import { startGameWithBuzzers } from './lobby';
import { playMcqToCorrection } from './pilot';

// Le refus du classement contre le vrai hub (US-ANG-008 CA-40). L'application ne propose « Afficher le classement » qu'entre deux
// questions (CA-35), états que le hub accepte (US-014 CA-2) : pour qu'il le refuse, le test proxifie la WebSocket de la page,
// retient la demande de classement, fait annoncer le titre de la question suivante au hub par la même connexion (le hub passe en
// QUESTION_TITLE) puis relâche la demande. L'application croit toujours avoir demandé le classement : seul le hub a changé d'état.
// Chaque étape cite les critères d'acceptation qu'elle prouve (US-ANG-* : l'application ; US-014 : le hub).
test('shows a discreet toast and no ranking when the hub refuses the ranking', async ({ page }) => {
    const proxy = await HubSocketProxy.install(page);
    const game = await createShortGame();
    const buzzers: FakeBuzzer[] = [];
    let command: HeldCommand;

    try {
        await test.step('the game is started from its lobby with the buzzers of Alice and Bob', async () => {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
        });

        await test.step('US-ANG-008 CA-35: the MCQ and the SPEED are played, the ranking button is offered before the third question', async () => {
            await playMcqToCorrection(page, buzzers, game.mcq.title, [game.mcq.correctLetter, game.mcq.wrongLetter]);
            await page.getByTestId('next-question').click();
            await page.getByTestId('trigger-title').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_open')));
            buzzers[1].buzz();
            await buzzers[1].waitFor('buzz_accepted');
            await page.getByTestId('validate').click();
            await expect(page.getByTestId('winner')).toBeVisible();
            await page.getByTestId('next-question').click();
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
            await expect(page.getByTestId('show-ranking')).toBeVisible();
        });

        await test.step('US-ANG-008 CA-36: the click on "Afficher le classement" is held on its way to the hub', async () => {
            const held = proxy.holdNext('trigger_intermediate_ranking');
            await page.getByTestId('show-ranking').click();
            command = await held;
        });

        await test.step('US-014 CA-2: while it is held, the hub is moved to QUESTION_TITLE by the title of the third question', async () => {
            proxy.sendToHub({ type: 'trigger_title' });
            await expect(page.getByTestId('question-title')).toHaveText(game.fillerTitles[0]);
            // Le titre de la MCQ jouée, puis celui de la troisième question.
            await Promise.all(buzzers.map(buzzer => expect.poll(() => titlesReceivedBy(buzzer)).toBe(2)));
        });

        await test.step('US-ANG-008 CA-40, US-014 CA-2: the hub refuses the ranking, the toast says so and no ranking opens', async () => {
            command.release();
            await expect(page.getByTestId('toast-message')).toHaveText('Classement indisponible dans cet état');
            await expect(page.getByTestId('ranking-title')).toHaveCount(0);
        });

        await test.step('US-014 CA-2: the refusal broadcast no ranking to the buzzers', async () => {
            buzzers.forEach(buzzer => expect(buzzer.receivedTypes()).not.toContain('intermediate_ranking'));
        });

        await test.step('the question goes on: its title is still shown and no other title was announced', async () => {
            await expect(page.getByTestId('question-title')).toHaveText(game.fillerTitles[0]);
            buzzers.forEach(buzzer => expect(titlesReceivedBy(buzzer)).toBe(2));
        });

        await test.step('the game is abandoned, which frees the hub', async () => {
            await page.getByTestId('abandon-game').click();
            await page.getByTestId('confirm').click();
            // Le toast du refus peut encore être à l'écran : on cherche celui de l'annulation parmi les toasts.
            await expect(page.getByTestId('toast-message').filter({ hasText: 'Partie annulée' })).toBeVisible();
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});

function titlesReceivedBy(buzzer: FakeBuzzer): number {
    return buzzer.receivedTypes().filter(type => type === 'question_title').length;
}
