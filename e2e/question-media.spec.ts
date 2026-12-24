import { expect, test } from '@playwright/test';
import { createBankQuestion, mediaPathsOf, storedMediaOf } from './hub';
import { bigPngBuffer, jpegBuffer, wavBuffer } from './media-files';

// L'image et le son d'une question, de l'envoi au retrait, contre le vrai hub (US-ANG-003 CA-33 à CA-39, hub US-016).
// Le hub ne sert `/uploads` qu'avec un jeton : la miniature n'apparaît que si l'application la lit elle-même (CA-39).

test.describe('the image and the sound of a question', () => {
    test('are sent, shown, replaced and removed against the real hub', async ({ page }) => {
        // Une action qui reste en attente dit laquelle dans le journal de l'échec, au lieu d'user les 30 s du test.
        page.setDefaultTimeout(10_000);
        const question = await createBankQuestion();
        const image = page.getByTestId('media-preview-image');
        const audio = page.getByTestId('media-preview-audio');

        await test.step('CA-33: a question being created has its zones disabled', async () => {
            await page.goto('/content/questions/new');
            await expect(page.getByTestId('media-dropzone-image')).toBeDisabled();
            await expect(page.getByTestId('media-dropzone-audio')).toBeDisabled();
        });

        await test.step('CA-34: an edited question has its zones enabled', async () => {
            await page.goto(`/content/questions/${question.id}`);
            await expect(page.getByTestId('media-dropzone-image')).toBeEnabled();
            await expect(page.getByTestId('media-dropzone-audio')).toBeEnabled();
        });

        await test.step('CA-35: a gif and an mp3 are refused before any request', async () => {
            await page.getByTestId('media-input-image').setInputFiles({ name: 'carte.gif', mimeType: 'image/gif', buffer: Buffer.from('gif') });
            await expect(page.getByTestId('media-error-image')).toHaveText('Seuls les fichiers JPEG, PNG ou WebP sont acceptés');
            await page.getByTestId('media-input-audio').setInputFiles({ name: 'son.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('mp3') });
            await expect(page.getByTestId('media-error-audio')).toHaveText('Seuls les fichiers WAV sont acceptés');
            expect(await mediaPathsOf(question.id)).toEqual({ image: null, audio: null });
        });

        await test.step('CA-36, CA-39: a jpeg is sent and its thumbnail is really drawn from the hub', async () => {
            await page.getByTestId('media-input-image').setInputFiles({ name: 'carte.jpg', mimeType: 'image/jpeg', buffer: await jpegBuffer(page, '#c83c78') });
            await expect(image).toBeVisible();
            await expect(page.getByTestId('media-name-image')).toHaveText(`${question.id}-image.jpg`);
            await expect(page.getByTestId('media-thumb-image')).toHaveJSProperty('naturalWidth', 24);
            expect((await mediaPathsOf(question.id)).image).toBe(`/uploads/questions/${question.id}-image.jpg`);
        });

        await test.step('CA-36: a wav is sent and shown by its name', async () => {
            await page.getByTestId('media-input-audio').setInputFiles({ name: 'son.wav', mimeType: 'audio/wav', buffer: wavBuffer() });
            await expect(audio).toBeVisible();
            await expect(page.getByTestId('media-name-audio')).toHaveText(`${question.id}-audio.wav`);
            expect((await mediaPathsOf(question.id)).audio).toBe(`/uploads/questions/${question.id}-audio.wav`);
        });

        await test.step('both media are still there after a reload', async () => {
            await page.reload();
            await expect(page.getByTestId('media-thumb-image')).toHaveJSProperty('naturalWidth', 24);
            await expect(audio).toBeVisible();
        });

        await test.step('a second jpeg replaces the first, and the thumbnail follows', async () => {
            const before = await page.getByTestId('media-thumb-image').getAttribute('src');
            await page.getByTestId('media-input-image').setInputFiles({ name: 'autre.jpg', mimeType: 'image/jpeg', buffer: await jpegBuffer(page, '#2060d0') });
            await expect(page.getByTestId('media-thumb-image')).not.toHaveAttribute('src', before!);
            await expect(page.getByTestId('media-thumb-image')).toHaveJSProperty('naturalWidth', 24);
        });

        await test.step('CA-37, CA-38: declining the confirmation keeps the image, accepting it removes the image', async () => {
            await page.getByTestId('media-remove-image').click();
            await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
            await expect(image).toBeVisible();
            await page.getByTestId('media-remove-image').click();
            await page.getByRole('dialog').getByRole('button', { name: 'Retirer' }).click();
            await expect(image).toHaveCount(0);
            await expect(page.getByTestId('media-dropzone-image')).toBeEnabled();
            expect((await mediaPathsOf(question.id)).image).toBeNull();
            await expect(audio).toBeVisible();
        });
    });

    test('lightens a big photo to what the buzzer can display before sending it to the real hub', async ({ page }) => {
        page.setDefaultTimeout(20_000);
        const question = await createBankQuestion();
        await page.goto(`/content/questions/${question.id}`);

        await page.getByTestId('media-input-image').setInputFiles({ name: 'vacances.png', mimeType: 'image/png', buffer: await bigPngBuffer(page) });

        const thumbnail = page.getByTestId('media-thumb-image');
        await expect(thumbnail).toHaveJSProperty('naturalWidth', 800, { timeout: 20_000 });
        await expect(thumbnail).toHaveJSProperty('naturalHeight', 533);
        // Ce que le hub garde est un JPEG de moins de 1 Mo, pas le PNG de plusieurs Mo.
        const stored = await storedMediaOf((await mediaPathsOf(question.id)).image!);
        expect(stored.type).toContain('image/jpeg');
        expect(stored.size).toBeLessThanOrEqual(1_000_000);
    });
});
