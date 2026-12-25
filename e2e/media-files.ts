import { Page } from '@playwright/test';

// Les fichiers de média que les tests envoient au hub.

// Un vrai jpeg, dessiné par le navigateur : le hub juge les octets, pas seulement le type annoncé (hub US-016 CA-9).
export async function jpegBuffer(page: Page, color: string): Promise<Buffer> {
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

// Une vraie photo trop grande pour le buzzer, dessinée par le navigateur : un PNG de 3000 × 2000 px, dégradé et grain (un aplat
// se comprimerait trop bien pour mettre la réduction à l'épreuve), sous les 10 Mo que l'application accepte.
export async function bigPngBuffer(page: Page): Promise<Buffer> {
    const base64 = await page.evaluate(async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 3000;
        canvas.height = 2000;
        const context = canvas.getContext('2d')!;
        const pixels = context.createImageData(3000, 2000);
        for (let index = 0; index < pixels.data.length; index += 4) {
            const pixel = index / 4;
            pixels.data[index] = (pixel % 3000) / 12 + Math.random() * 3;
            pixels.data[index + 1] = Math.floor(pixel / 3000) / 8 + Math.random() * 3;
            pixels.data[index + 2] = 128 + Math.random() * 3;
            pixels.data[index + 3] = 255;
        }
        context.putImageData(pixels, 0, 0);
        const blob = await new Promise<Blob>(resolve => canvas.toBlob(result => resolve(result!), 'image/png'));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = '';
        for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        return btoa(binary);
    });
    return Buffer.from(base64, 'base64');
}

// Un wav PCM de 100 ms de silence, mono, 8 kHz.
export function wavBuffer(): Buffer {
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
