import { expect, Page, test } from '@playwright/test';
import { createBankQuestion, mediaPathsOf } from './hub';

// L'image et le son d'une question, de l'envoi au retrait, contre le vrai hub (US-ANG-003 CA-33 à CA-39, hub US-016).
// Le hub ne sert `/uploads` qu'avec un jeton : la miniature n'apparaît que si l'application la lit elle-même (CA-39).

// Un vrai jpeg, dessiné par le navigateur : le hub juge les octets, pas seulement le type annoncé (hub US-016 CA-9).
async function jpegBuffer(page: Page, color: string): Promise<Buffer> {
    const base64 = await page.evaluate(async (fill: string) => {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 16;
        const context = canvas.getContext('2d')!;
        context.fillStyle = fill;
        context.fillRect(0, 0, 24, 16);
        const blob = await new Promise<Blob>(resolve => canvas.toBlob(result => resolve(result!), 'image/jpeg'));
        return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
    }, color);
    return Buffer.from(base64, 'base64');
}

// Un wav PCM de 100 ms de silence, mono, 8 kHz.
function wavBuffer(): Buffer {
    const samples = 800;
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + samples, 4);
    header.write('WAVEfmt ', 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(8000, 24);
    header.writeUInt32LE(8000, 28);
    header.writeUInt16LE(1, 32);
    header.writeUInt16LE(8, 34);
    header.write('data', 36);
    header.writeUInt32LE(samples, 40);
    return Buffer.concat([header, Buffer.alloc(samples, 128)]);
}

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

        await test.step('CA-35: a png and an mp3 are refused before any request', async () => {
            await page.getByTestId('media-input-image').setInputFiles({ name: 'carte.png', mimeType: 'image/png', buffer: Buffer.from('png') });
            await expect(page.getByTestId('media-error-image')).toHaveText('Seuls les fichiers JPEG sont acceptés');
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
});
