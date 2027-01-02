import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { completeGame, createShortGame, deleteGame } from './hub';
import { HubSocketProxy } from './hub-socket';
import { startGameWithBuzzers } from './lobby';

// Le pilotage sans connexion, contre le vrai hub : la coupure est tenue (l'application ne retrouve pas le hub tant que le test ne rend pas
// le réseau), ce que la reconnexion immédiate de `cutConnection` ne laisse pas voir.
test('locks the commands of the pilot screen during a cut and unlocks them when the hub is back (US-ANG-008 CA-90)', async ({ page }) => {
    page.setDefaultTimeout(15_000);
    const proxy = await HubSocketProxy.install(page);
    const game = await createShortGame();
    let buzzers: FakeBuzzer[] = [];
    const sounds = ['sound-waiting', 'sound-suspense'];

    // Coupe le réseau, lit l'état de chaque commande, puis rend le réseau : elles se réactivent. Aucun toast ne dit la coupure (décision #337).
    const checkLockedDuringACut = async (commands: string[]) => {
        for (const command of commands) {
            await expect(page.getByTestId(command)).toBeEnabled();
        }
        await proxy.cutNetwork();
        for (const command of commands) {
            await expect(page.getByTestId(command)).toBeDisabled();
        }
        await expect(page.getByTestId('toast-body')).toHaveCount(0);
        proxy.restoreNetwork();
        for (const command of commands) {
            await expect(page.getByTestId(command)).toBeEnabled();
        }
    };

    try {
        await test.step('the game is started: the first question has not been triggered', async () => {
            buzzers = await startGameWithBuzzers(page, game, ['01', '02']);
            await expect(page.getByTestId('trigger-title')).toBeEnabled();
        });

        await test.step('a cut locks "Lancer la première question" and the sounds, the return unlocks them', async () => {
            await checkLockedDuringACut(['trigger-title', ...sounds]);
        });

        await test.step('the first question is open: a cut locks "Afficher les choix" and the sounds', async () => {
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            await checkLockedDuringACut(['show-choices', ...sounds]);
        });

        await test.step('the question is corrected: a cut locks "Question suivante", "Classement aux buzzers" and the sounds', async () => {
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            buzzers[0].answer(game.mcq.correctLetter);
            buzzers[1].answer(game.mcq.wrongLetter);
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('answer_received')));
            await page.getByTestId('correct').click();
            await expect(page.locator('[data-testid="choice"][data-state="correct"]')).toBeVisible();
            await checkLockedDuringACut(['next-question', 'show-ranking', ...sounds]);
        });
    } finally {
        proxy.restoreNetwork();
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id).catch((error: unknown) => console.error('Cleanup of the offline scenario failed:', error));
    }
});

// Une partie que le hub finit pendant la coupure (US-ANG-010 CA-18) : l'application ne l'apprend qu'au `game_state_sync` de la reconnexion.
test('opens the results of a game the hub completed during a cut (US-ANG-010 CA-18)', async ({ page }) => {
    page.setDefaultTimeout(15_000);
    const proxy = await HubSocketProxy.install(page);
    const game = await createShortGame();
    let buzzers: FakeBuzzer[] = [];

    try {
        // Le hub ne finit une partie que hors question (422 INVALID_TRANSITION sinon) : ici, avant la première.
        await test.step('the game is started, no question is triggered yet', async () => {
            buzzers = await startGameWithBuzzers(page, game, ['01', '02']);
            await expect(page.getByTestId('trigger-title')).toBeEnabled();
        });

        await test.step('the network falls, the game is completed at the hub while the application cannot hear it', async () => {
            await proxy.cutNetwork();
            await expect(page.getByTestId('sound-waiting')).toBeDisabled();
            await completeGame(game.id);
            await expect(page).toHaveURL(/\/pilot\/play$/);
        });

        await test.step('the network comes back: the sync says the game is completed, the results open', async () => {
            proxy.restoreNetwork();
            await expect(page).toHaveURL(/\/pilot\/results$/);
        });
    } finally {
        proxy.restoreNetwork();
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id).catch((error: unknown) => console.error('Cleanup of the completed-in-cut scenario failed:', error));
    }
});
