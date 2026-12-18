import { expect, Locator, Page } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';

export interface ExpectedRow {
    // « — » sans classement du hub (avant la première correction, partie reprise).
    rank: string;
    name: string;
    // Le `data-buzzer` de l'avatar : l'ordre du participant (US-ANG-008 CA-70).
    buzzer: string;
    // « ▲k », « ▼k » ou « = » (CA-83).
    move: string;
    // « X pts ».
    score: string;
    // Le temps cumulé de l'infobulle tel que l'écran l'écrit (« 20,0 s ») ; sans lui, seulement renseigné (il dépend de la vitesse
    // du test) ; `null` : l'infobulle ne porte que le nom (aucun classement du hub encore).
    time?: string | null;
}

// Le classement permanent de la colonne de droite (US-ANG-008 CA-83).
export function rankingRows(page: Page): Locator {
    return page.getByTestId('ranking-row');
}

// Le clic sur « Classement aux buzzers » (CA-85) : les buzzers reçoivent `intermediate_ranking` (US-014 CA-10), rien ne s'ouvre dans
// l'application, le classement de droite clignote et prend l'ordre du message du hub, lu ici. Rend les noms dans cet ordre.
export async function sendRanking(page: Page, buzzers: FakeBuzzer[]): Promise<string[]> {
    const panel = page.locator('app-ranking-panel');
    const flash = await panel.getAttribute('data-flash');
    await page.getByTestId('show-ranking').click();
    const messages = await Promise.all(buzzers.map(buzzer => buzzer.waitFor('intermediate_ranking')));
    await expect(panel).toHaveAttribute('data-flash', flash === 'odd' ? 'even' : 'odd');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const [names, ...others] = messages.map(message => (message['ranking'] as { participant_name: string }[]).map(entry => entry.participant_name));
    others.forEach(other => expect(other).toEqual(names));
    await expect(page.getByTestId('ranking-name')).toHaveText(names);
    return names;
}

// Les lignes du classement à l'écran, dans l'ordre.
export async function expectRows(page: Page, expected: ExpectedRow[]): Promise<void> {
    const rows = rankingRows(page);
    await expect(rows).toHaveCount(expected.length);
    for (const [index, row] of expected.entries()) {
        const line = rows.nth(index);
        await expect(line.getByTestId('ranking-rank')).toHaveText(row.rank);
        await expect(line.getByTestId('ranking-name')).toHaveText(row.name);
        await expect(line.getByTestId('ranking-avatar')).toHaveAttribute('data-buzzer', row.buzzer);
        await expect(line.getByTestId('ranking-move')).toHaveText(row.move);
        await expect(line.getByTestId('ranking-score')).toHaveText(row.score);
        const tooltip = row.time === null ? row.name : `${row.name} · temps cumulé ${row.time ?? ''}`;
        await expect(line).toHaveAttribute('title', row.time === undefined ? new RegExp(`^${row.name} · temps cumulé \\d+,\\d s$`) : tooltip);
    }
}

// Le temps cumulé de l'infobulle d'une ligne, en secondes.
export async function timeOfRow(row: Locator): Promise<number> {
    const title = await row.getAttribute('title');
    return Number.parseFloat((title?.split('temps cumulé ')[1] ?? '').replace(',', '.'));
}
