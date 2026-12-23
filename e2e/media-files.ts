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
