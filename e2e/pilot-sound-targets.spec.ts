import { expect, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { createJingle, createShortGame, deleteGame, deleteJingle } from './hub';
import { startGameWithBuzzers } from './lobby';

// Le ciblage d'un jingle contre le vrai hub, avec deux faux buzzers (US-ANG-005 CA-16, CA-17) : le jingle choisi n'arrive qu'aux
// buzzers cochés ; avec « Tous », aux deux. L'absence d'un message se prouve par un aller-retour du buzzer avec le hub
// (`roundTrip`), pas par un délai. La partie et le jingle sont supprimés à la fin.
test.describe('the buzzers targeted by a jingle, against the real hub', () => {
    test('plays the jingle on the checked buzzer only, then on both with "Tous"', async ({ page }) => {
        const game = await createShortGame(20, ['Alice', 'Bob']);
        const jingle = await createJingle();
        const buzzers: FakeBuzzer[] = [];

        try {
            buzzers.push(...await startGameWithBuzzers(page, game, ['01', '02']));
            const [first, second] = buzzers;
            await page.getByTestId('jingle-select').selectOption({ label: jingle.name });
            await expect(page.getByTestId('target-buzzer')).toHaveCount(2);

            await page.getByTestId('target-buzzer').nth(1).check();
            await expect(page.getByTestId('target-all')).not.toBeChecked();
            await page.getByTestId('send-jingle').click();

            const played = await second.waitFor('play_sound_url');
            expect(played['sound_id']).toBe(jingle.id);
            await first.roundTrip();
            expect(first.receivedTypes()).not.toContain('play_sound_url');

            await page.getByTestId('target-all').check();
            await expect(page.getByTestId('target-buzzer').nth(1)).not.toBeChecked();
            await page.getByTestId('send-jingle').click();

            expect((await first.waitFor('play_sound_url'))['sound_id']).toBe(jingle.id);
            expect((await second.waitFor('play_sound_url'))['sound_id']).toBe(jingle.id);
        } finally {
            buzzers.forEach(buzzer => buzzer.close());
            await deleteGame(game.id);
            await deleteJingle(jingle.id);
        }
    });
});
