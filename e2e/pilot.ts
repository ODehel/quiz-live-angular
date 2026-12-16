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
    await expect(page.getByTestId('correct-banner')).toBeVisible();
}
