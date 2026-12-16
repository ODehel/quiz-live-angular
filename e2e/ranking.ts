import { expect, Locator, Page } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';

export interface ExpectedRow {
    rank: string;
    name: string;
    // Le `data-buzzer` de l'avatar : l'ordre du participant (US-ANG-008 CA-70).
    buzzer: string;
    delta: string;
    score: string;
    // Le temps cumulé tel que l'écran l'écrit (« 20,0 s ») ; sans lui, seulement renseigné (il dépend de la vitesse du test).
    time?: string;
}

// Le clic sur « Afficher le classement » : les deux buzzers reçoivent `intermediate_ranking` (US-014 CA-10) et l'écran s'ouvre.
// L'ordre de l'écran est celui du message du hub, lu ici une fois pour toutes les ouvertures. Rend les noms dans cet ordre.
export async function showRanking(page: Page, buzzers: FakeBuzzer[]): Promise<string[]> {
    await page.getByTestId('show-ranking').click();
    const messages = await Promise.all(buzzers.map(buzzer => buzzer.waitFor('intermediate_ranking')));
    await expect(page.getByTestId('ranking-title')).toBeVisible();
    const [names, ...others] = messages.map(message => (message['ranking'] as { participant_name: string }[]).map(entry => entry.participant_name));
    others.forEach(other => expect(other).toEqual(names));
    await expect(page.getByTestId('ranking-name')).toHaveText(names);
    return names;
}

// Les lignes du classement à l'écran, dans l'ordre.
export async function expectRows(rows: Locator, expected: ExpectedRow[]): Promise<void> {
    await expect(rows).toHaveCount(expected.length);
    for (const [index, row] of expected.entries()) {
        const line = rows.nth(index);
        await expect(line.getByTestId('ranking-rank')).toHaveText(row.rank);
        await expect(line.getByTestId('ranking-name')).toHaveText(row.name);
        await expect(line.getByTestId('ranking-avatar')).toHaveAttribute('data-buzzer', row.buzzer);
        await expect(line.getByTestId('ranking-delta')).toHaveText(row.delta);
        await expect(line.getByTestId('ranking-score')).toHaveText(row.score);
        await expect(line.getByTestId('ranking-time')).toHaveText(row.time ?? /\S/);
    }
}
