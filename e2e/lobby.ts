import { expect, Page } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { buzzerAccount, ShortGame } from './hub';

// Connecte les buzzers dans l'ordre donné, chacun attendu à sa place du lobby avant le suivant : l'ordre de connexion fixe le
// participant (US-ANG-007 CA-9), le buzzer de rang N prend la place du participant N avec son username (CA-11).
export async function connectInSeatOrder(page: Page, game: ShortGame, numbers: string[]): Promise<FakeBuzzer[]> {
    const buzzers: FakeBuzzer[] = [];
    try {
        for (const [rank, number] of numbers.entries()) {
            buzzers.push(await FakeBuzzer.connect(number));
            const seat = page.getByRole('listitem').filter({ has: page.getByTestId('participant-name') }).nth(rank);
            await expect(seat.getByTestId('participant-name')).toHaveText(game.participants[rank]);
            await expect(seat.getByTestId('participant-buzzer')).toHaveText(buzzerAccount(number).username);
        }
    } catch (error) {
        // Le test ne reçoit rien en cas d'échec : les buzzers déjà connectés sont fermés ici.
        buzzers.forEach(buzzer => buzzer.close());
        throw error;
    }
    return buzzers;
}

// Ouvre le lobby de la partie depuis la liste (US-ANG-006 CA-5), y connecte les buzzers dans l'ordre donné puis démarre la
// partie (US-ANG-007 CA-17) : le pilotage est ouvert au retour.
export async function startGameWithBuzzers(page: Page, game: ShortGame, numbers: string[]): Promise<FakeBuzzer[]> {
    await page.goto('/games');
    await page.getByTestId('game-row').filter({ hasText: game.quizName }).getByTestId('game-view').click();
    await expect(page).toHaveURL(/\/pilot\/lobby$/);
    const buzzers = await connectInSeatOrder(page, game, numbers);
    try {
        await page.getByTestId('start-game').click();
        await expect(page).toHaveURL(/\/pilot\/play$/);
    } catch (error) {
        buzzers.forEach(buzzer => buzzer.close());
        throw error;
    }
    return buzzers;
}
