import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createShortGame, deleteGame, gameStatus, HUB_HEALTH_URL } from './hub';
import { startGameWithBuzzers } from './lobby';
import { playMcqToCorrection, playSpeedToWinner } from './pilot';
import { expectRows, sendRanking } from './ranking';

// Le hub tombe en pleine question puis revient sur la même base, contre le vrai hub (US-019 CA-2, CA-3 ; US-ANG-006 CA-6, US-ANG-008
// CA-45, CA-84, décision #306) : la partie est jouée jusqu'à une MCQ ouverte, avec un vote ; le hub est tué sans prévenir (SIGKILL) puis
// relancé (`scripts/e2e-hub.mjs`). Le hub rouvre la partie avant d'écouter, à la première question qui n'est pas terminée ; le maître
// la reprend par « Voir » avec les points déjà gagnés, rejoue la question interrompue et le classement l'ajoute à ces points.
// La MCQ interrompue n'est pas la SPEED : la reprise d'une SPEED sans gagnant est en cours de changement côté hub.
// Chaque étape cite les critères d'acceptation qu'elle prouve.
test('resumes the game at the question the hub was playing when it fell', async ({ page }) => {
    const game = await createShortGame();
    const [alice, bob] = game.participants;
    const interrupted = game.fillerTitles[0];
    const questionCount = 2 + game.fillerTitles.length;
    let buzzers: FakeBuzzer[] = [];

    try {
        await test.step('the MCQ and the SPEED are played to the end, then a third question is open with the vote of Alice', async () => {
            buzzers = await startGameWithBuzzers(page, game, ['01', '02']);
            await playMcqToCorrection(page, buzzers, game.mcq.title, [game.mcq.correctLetter, game.mcq.wrongLetter]);
            await playSpeedToWinner(page, buzzers, { buzzerIndex: 1, name: bob });
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(interrupted);
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            buzzers[0].answer(game.mcq.correctLetter);
            await buzzers[0].waitFor('answer_received');
            await expect(page.getByTestId('answer-count')).toHaveText('1 / 2 ont voté');
        });

        await test.step('the hub falls without a word, the application and the buzzers lose it', async () => {
            // Une attente d'un message qui ne vient jamais : elle est rejetée quand la socket tombe.
            const lost = buzzers.map(buzzer => buzzer.waitFor('never_sent').then(() => 'still connected', (error: Error) => error.message));
            execFileSync(process.execPath, ['scripts/e2e-hub.mjs', 'crash'], { stdio: 'inherit' });
            expect(await Promise.all(lost)).toEqual(buzzers.map(() => expect.stringMatching(/socket (closed|error)/)));
            await expect(page.getByTestId('connection-label')).not.toHaveText('Connecté');
        });

        await test.step('US-019 CA-2, CA-3, CA-8: the hub comes back on its base and reopens the game before it listens', async () => {
            execFileSync(process.execPath, ['scripts/e2e-hub.mjs', 'start'], { stdio: 'inherit' });
            await expect.poll(() => gameStatus(game.id)).toBe('OPEN');
        });

        await test.step('the application finds the hub again, then a reload resumes nothing by itself (decision #306)', async () => {
            await page.reload();
            await expect(page).toHaveURL(/\/dashboard$/);
            await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
        });

        await test.step('the buzzers come back and are told the game, without the question the hub lost (US-012 CA-31 to CA-38)', async () => {
            buzzers = [await FakeBuzzer.connect('01'), await FakeBuzzer.connect('02')];
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('game_resumed')));
            await Promise.all(buzzers.map(buzzer => buzzer.roundTrip()));
            buzzers.forEach(buzzer => expect(buzzer.receivedTypes().slice(0, 2)).toEqual(['auth_success', 'game_resumed']));
        });

        await test.step('US-ANG-006 CA-6: the game is "En cours" in the list, "Voir" opens the pilot screen', async () => {
            await page.getByTestId('nav-games').click();
            const row = page.getByTestId('game-row').filter({ hasText: game.quizName });
            await expect(row.getByTestId('game-status')).toHaveText('En cours');
            await row.getByTestId('game-view').click();
            await expect(page).toHaveURL(/\/pilot\/play$/);
        });

        await test.step('US-019 CA-3, decision #306 (a): the game resumes at the interrupted question, not after it', async () => {
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
            await expect(page.getByTestId('show-ranking')).toBeVisible();
        });

        await test.step('US-ANG-008 CA-84: the ranking has the points the hub kept, without the vote that was not corrected', async () => {
            await expect(page.getByTestId('ranking-meta')).toHaveText('à la reprise de la partie');
            await expectRows(page, [
                { rank: '—', name: bob, buzzer: '2', move: '=', score: `${game.speed.points} pts`, time: null },
                { rank: '—', name: alice, buzzer: '1', move: '=', score: `${game.mcq.points} pts`, time: null },
            ]);
        });

        await test.step('the interrupted question is played again from its start: Alice and Bob answer it, then it is corrected', async () => {
            await page.getByTestId('trigger-title').click();
            await expect(page.getByTestId('question-title')).toHaveText(interrupted);
            await expect(page.getByTestId('question-progress')).toContainText(`Question 3 / ${questionCount}`);
            await page.getByTestId('show-choices').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
            await expect(page.getByTestId('answer-count')).toHaveText('0 / 2 ont voté');
            buzzers[0].answer(game.mcq.correctLetter);
            buzzers[1].answer(game.mcq.wrongLetter);
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('answer_received')));
            await page.getByTestId('correct').click();
            await expect(page.locator('[data-testid="choice"][data-state="correct"]')).toBeVisible();
        });

        await test.step('US-ANG-008 CA-85, decision #312 A: the ranking adds the corrected question to the points kept before the fall, with no move since none was known', async () => {
            expect(await sendRanking(page, buzzers)).toEqual([alice, bob]);
            await expect(page.getByTestId('ranking-meta')).toHaveText('après la question 3');
            await expectRows(page, [
                { rank: '1', name: alice, buzzer: '1', move: '=', score: `${game.mcq.points * 2} pts` },
                { rank: '2', name: bob, buzzer: '2', move: '=', score: `${game.speed.points} pts` },
            ]);
        });

        await test.step('the game is abandoned, which frees the hub', async () => {
            await page.getByTestId('abandon-game').click();
            await page.getByTestId('confirm').click();
            await expect(page.getByTestId('toast-message')).toHaveText('Partie annulée');
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        // Un scénario rouge entre la chute et le retour laisserait le hub éteint à tous les suivants.
        await ensureHubIsUp();
        await deleteGame(game.id);
    }
});

async function ensureHubIsUp(): Promise<void> {
    const up = await fetch(HUB_HEALTH_URL).then(response => response.ok, () => false);
    if (!up) {
        execFileSync(process.execPath, ['scripts/e2e-hub.mjs', 'start'], { stdio: 'inherit' });
    }
}
