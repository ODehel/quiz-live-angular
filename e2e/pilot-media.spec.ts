import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { attachMedia, buzzerAccount, createGame, createShortQuiz, deleteGame, tokenOf } from './hub';
import { startGameWithBuzzers } from './lobby';
import { jpegBuffer, wavBuffer } from './media-files';
import { playMcqToCorrection } from './pilot';

// L'image et le son d'une question annoncés aux buzzers depuis le pilotage, contre le vrai hub (US-ANG-008 CA-86 et CA-87, hub US-016 CA-41 à CA-43) :
// la première question a une image, la deuxième une image et un son, la troisième rien.
test('announces the image and the sound of the question to come to the buzzers', async ({ page }) => {
    const quiz = await createShortQuiz();
    const jpeg = await jpegBuffer(page, '#c83c78');
    await attachMedia(quiz.mcq.id, 'image', jpeg);
    await attachMedia(quiz.speed.id, 'image', jpeg);
    await attachMedia(quiz.speed.id, 'audio', wavBuffer());
    const game = await createGame(quiz);
    const buzzers: FakeBuzzer[] = [];
    const image = page.getByTestId('announce-image');
    const sound = page.getByTestId('announce-sound');
    const receivedByAll = () => Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_media')));

    try {
        buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));

        await test.step('CA-86: before the first question, only its image is offered', async () => {
            await expect(image).toHaveText("Montrer l'image");
            await expect(sound).toHaveCount(0);
        });

        await test.step('CA-87: every buzzer receives the image, and can read the file with its own token', async () => {
            await image.click();
            const messages = await receivedByAll();
            for (const message of messages) {
                expect(message).toMatchObject({ question_index: 0, media: 'image' });
            }
            const { username, password } = buzzerAccount('01');
            const file = await fetch(String(messages[0]['url']), { headers: { authorization: `Bearer ${await tokenOf(username, password)}` } });
            expect(file.status).toBe(200);
            expect(Buffer.from(await file.arrayBuffer()).equals(jpeg)).toBe(true);
        });

        await test.step('CA-87: the button says the image has been sent, and sends it again', async () => {
            await expect(image).toHaveText('Image envoyée');
            await image.click();
            await receivedByAll();
        });

        await test.step('CA-86: nothing is offered during the question', async () => {
            await playMcqToCorrection(page, buzzers, game.mcq.title, [game.mcq.correctLetter, game.mcq.wrongLetter], async () => {
                await expect(image).toHaveCount(0);
            });
            await expect(image).toHaveCount(0);
        });

        await test.step('CA-86, CA-87: the next question offers its own image and sound, neither sent yet', async () => {
            await page.getByTestId('next-question').click();
            await expect(image).toHaveText("Montrer l'image");
            await expect(sound).toHaveText('Jouer le son');
            await sound.click();
            for (const message of await receivedByAll()) {
                expect(message).toMatchObject({ question_index: 1, media: 'sound' });
            }
            await expect(sound).toHaveText('Son envoyé');
            await expect(image).toHaveText("Montrer l'image");
        });

        await test.step('CA-86: a question without media offers nothing', async () => {
            await page.getByTestId('trigger-title').click();
            await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_open')));
            buzzers[0].buzz();
            await buzzers[0].waitFor('buzz_accepted');
            await page.getByTestId('validate').click();
            const read = page.waitForResponse(response => response.request().method() === 'GET' && /\/api\/v1\/questions\/[^/?]+$/.test(response.url()));
            await page.getByTestId('next-question').click();
            await read;
            await expect(page.getByTestId('trigger-title')).toBeEnabled();
            await expect(image).toHaveCount(0);
            await expect(sound).toHaveCount(0);
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
        await deleteGame(game.id);
    }
});
