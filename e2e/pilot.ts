import { expect, Page } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';

// Une MCQ jouée jusqu'à sa correction : titre (US-ANG-008 CA-8), choix, un vote par buzzer (la lettre à son rang), correction
// et sa carte « Réponse correcte » (CA-58). Une lettre absente : ce buzzer ne vote pas. Chaque clic attend l'état qu'il produit. `whileOpen` : ce que le test observe une
// fois les choix affichés, la question encore ouverte aux votes.
export async function playMcqToCorrection(
    page: Page, buzzers: FakeBuzzer[], title: string, letters: (string | undefined)[], whileOpen?: () => Promise<void>,
): Promise<void> {
    await page.getByTestId('trigger-title').click();
    await expect(page.getByTestId('question-title')).toHaveText(title);
    await page.getByTestId('show-choices').click();
    await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
    await whileOpen?.();
    const votes = buzzers.flatMap((buzzer, rank) => {
        const letter = letters[rank];
        return letter === undefined ? [] : [{ buzzer, letter }];
    });
    votes.forEach(({ buzzer, letter }) => buzzer.answer(letter));
    await Promise.all(votes.map(({ buzzer }) => buzzer.waitFor('answer_received')));
    await page.getByTestId('correct').click();
    await expect(page.locator('[data-testid="choice"][data-state="correct"]')).toBeVisible();
}

// Une SPEED jouée jusqu'à son gagnant puis la question suivante : « Question suivante », titre, le buzzer de cet indice buzze (le hub
// l'accepte), l'écran le nomme, le maître valide (US-ANG-008 CA-26, CA-28) et la suite est proposée. Chaque clic attend l'état qu'il produit.
export async function playSpeedToWinner(page: Page, buzzers: FakeBuzzer[], winner: { buzzerIndex: number; name: string }): Promise<void> {
    await page.getByTestId('next-question').click();
    await page.getByTestId('trigger-title').click();
    await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_open')));
    buzzers[winner.buzzerIndex].buzz();
    await buzzers[winner.buzzerIndex].waitFor('buzz_accepted');
    await expect(page.getByTestId('current-buzzer')).toHaveText(winner.name);
    await page.getByTestId('validate').click();
    await expect(page.getByTestId('winner')).toHaveText(winner.name);
    await page.getByTestId('next-question').click();
    await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
}
