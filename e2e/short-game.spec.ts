import { expect, Page, test } from '@playwright/test';
import { FakeBuzzer } from './fake-buzzer';
import { buzzerAccount, createShortGame } from './hub';

// Une partie courte de bout en bout contre le vrai hub : lobby, une MCQ, une SPEED, les MCQ de remplissage (le hub exige
// 10 questions par quiz), résultats finaux.
// La partie est créée par l'API du hub mais démarrée depuis le lobby de l'application (l'application ne reprend jamais une partie
// démarrée ailleurs). Chaque étape cite les critères d'acceptation qu'elle prouve.
test('plays a short game from the lobby to the final results', async ({ page }) => {
    const game = await createShortGame();
    const [alice, bob] = game.participants;
    const buzzers: FakeBuzzer[] = [];
    const questionCount = 2 + game.fillerTitles.length;

    try {
        await test.step('US-ANG-006 CA-5: "Voir" on the pending game opens its lobby', async () => {
            await page.goto('/games');
            await page.getByTestId('game-row').filter({ hasText: game.quizName }).getByTestId('game-view').click();
            await expect(page).toHaveURL(/\/pilot\/lobby$/);
        });

        await test.step('US-ANG-007 CA-29: the lobby header shows the quiz name and its question count', async () => {
            await expect(page.getByTestId('lobby-title')).toHaveText(game.quizName);
            await expect(page.getByTestId('question-count')).toHaveText(`${questionCount} questions`);
        });

        await test.step('US-ANG-007 CA-9, CA-11: each buzzer takes the seat of the participant of its connection rank', async () => {
            // Connectés un par un, chacun attendu au lobby avant le suivant : l'ordre de connexion fixe le participant (CA-9).
            for (const [rank, number] of ['01', '02'].entries()) {
                buzzers.push(await FakeBuzzer.connect(number));
                const seat = page.getByRole('listitem').filter({ has: page.getByTestId('participant-name') }).nth(rank);
                await expect(seat.getByTestId('participant-name')).toHaveText(game.participants[rank]);
                await expect(seat.getByTestId('participant-buzzer')).toHaveText(buzzerAccount(number).username);
            }
        });

        await test.step('US-ANG-007 CA-6, CA-7, CA-30: the lobby is ready with two buzzers for two participants', async () => {
            await expect(page.getByTestId('readiness-status')).toHaveText('Prêt');
            await expect(page.getByTestId('connected-count')).toHaveText('2');
            await expect(page.getByTestId('participant-count')).toHaveText('2');
            await expect(page.getByTestId('readiness-subtitle')).toHaveText('2 buzzers connectés sur 2 attendus');
        });

        await test.step('US-ANG-007 CA-17: starting the game from the lobby opens the piloting', async () => {
            await page.getByTestId('start-game').click();
            await expect(page).toHaveURL(/\/pilot\/play$/);
        });

        await test.step('US-ANG-008 CA-5: before the first question, the quiz name and the launch button', async () => {
            await expect(page.getByTestId('quiz-name')).toHaveText(game.quizName);
            await expect(page.getByTestId('trigger-title')).toHaveText('Lancer la première question');
        });

        const [first, second] = buzzers;

        await test.step('US-ANG-008 CA-8, CA-51, CA-54: the MCQ title, its type, its rank and its time limit', async () => {
            await page.getByTestId('trigger-title').click();
            await first.waitFor('question_title');
            await expect(page.getByTestId('question-title')).toHaveText(game.mcq.title);
            await expect(page.getByTestId('type-tag')).toHaveText('MCQ');
            await expect(page.getByTestId('question-progress')).toContainText(`Question 1 / ${questionCount}`);
            await expect(page.getByTestId('chrono-limit')).toHaveText(`/ ${game.mcq.timeLimit}s`);
        });

        await test.step('US-ANG-008 CA-9, CA-11: "Afficher les choix" shows the four choices', async () => {
            await page.getByTestId('show-choices').click();
            await Promise.all([first.waitFor('question_choices'), second.waitFor('question_choices')]);
            await expect(page.getByTestId('choice-text')).toHaveText(game.mcq.choices);
        });

        await test.step('US-ANG-008 CA-13, CA-59, CA-14: the buzzers vote, then "Corriger" is enabled', async () => {
            first.answer(game.mcq.correctLetter);
            second.answer(game.mcq.wrongLetter);
            await Promise.all([first.waitFor('answer_received'), second.waitFor('answer_received')]);
            await expect(page.getByTestId('answer-count')).toHaveText('2 / 2 ont voté');
            await expect(page.getByTestId('correct')).toBeEnabled();
        });

        await test.step('US-ANG-008 CA-16, CA-18, CA-58, CA-60: the correction shows the right answer and who found it', async () => {
            await page.getByTestId('correct').click();
            const correctCard = page.getByTestId('choice').filter({ has: page.getByTestId('correct-banner') });
            await expect(correctCard.getByTestId('choice-text')).toHaveText(game.mcq.correctAnswer);
            // « Les mauvaises grisées » (CA-18) : lu sur le rendu du navigateur, une opacité réduite, sans en fixer la valeur.
            const wrongCards = page.getByTestId('choice').filter({ hasNot: page.getByTestId('correct-banner') });
            await expect(wrongCards).toHaveCount(game.mcq.choices.length - 1);
            await expect.poll(() => wrongCards.evaluateAll(cards => cards.every(card => Number(getComputedStyle(card).opacity) < 1))).toBe(true);
            await expect(page.getByTestId('stat-detail').first()).toHaveText('1 joueur sur 2 a trouvé la bonne réponse');
        });

        await test.step('US-ANG-008 CA-21, CA-5: "Question suivante" leads to the next question button', async () => {
            await page.getByTestId('next-question').click();
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
        });

        await test.step('US-ANG-008 CA-23, CA-24, CA-66: the SPEED question opens with its title, its running chrono, its expected answer and no decision buttons', async () => {
            await page.getByTestId('trigger-title').click();
            await first.waitFor('question_open');
            await expect(page.getByTestId('question-title')).toHaveText(game.speed.title);
            await expect(page.getByTestId('type-tag')).toHaveText('SPEED');
            await expect(page.getByTestId('expected-answer')).toHaveText(game.speed.answer);
            await expect(page.getByTestId('validate')).toHaveCount(0);
            // « Chrono démarré » (CA-23) : le temps restant passe sous la limite sans action du maître du jeu.
            await expect.poll(async () => parseInt(await page.getByTestId('chrono').innerText(), 10)).toBeLessThan(game.speed.timeLimit);
        });

        await test.step('US-ANG-008 CA-26: the buzz of Bob is shown with the decision buttons', async () => {
            await second.waitFor('question_open');
            second.buzz();
            await second.waitFor('buzz_accepted');
            await expect(page.getByTestId('current-buzzer')).toHaveText(bob);
            await expect(page.getByTestId('validate')).toBeEnabled();
        });

        await test.step('US-ANG-008 CA-28, CA-32: the game master validates, Bob wins the points of the question', async () => {
            await page.getByTestId('validate').click();
            await expect(page.getByTestId('winner')).toHaveText(bob);
            await expect(page.getByTestId('winner-points')).toHaveText(`+${game.speed.points} points`);
        });

        await test.step('US-ANG-008 CA-34, CA-21: "Question suivante" after the SPEED leads to the next question button', async () => {
            await page.getByTestId('next-question').click();
            await expect(page.getByTestId('trigger-title')).toHaveText('Déclencher la question');
        });

        await test.step('US-ANG-008 CA-8, CA-58: each filler MCQ shows its title, then the « Réponse correcte » banner once both buzzers answered wrong', async () => {
            for (const [index, title] of game.fillerTitles.entries()) {
                await playMcqNobodyFinds(page, buzzers, title, game.mcq.wrongLetter);
                if (index < game.fillerTitles.length - 1) {
                    await page.getByTestId('next-question').click();
                }
            }
        });

        await test.step('US-ANG-008 CA-22, CA-6: after the last question, the final results open', async () => {
            await page.getByTestId('next-question').click();
            await expect(page).toHaveURL(/\/pilot\/results$/);
        });

        await test.step('US-ANG-008 CA-42, CA-44: the podium ranks Bob then Alice with their final scores', async () => {
            // Le CDC dit « les 3 premiers » sans dire ce que montre un podium de deux joueurs : seuls les deux premiers rangs sont lus.
            // Le CDC ne fixe pas non plus le format du score : seul le nombre est lu, entier (« 140 » ne passe pas pour 40).
            const names = page.getByTestId('podium-name');
            const scores = page.getByTestId('podium-score');
            await expect(names.nth(0)).toHaveText(bob);
            await expect(scores.nth(0)).toHaveText(wholeNumber(game.speed.points));
            await expect(names.nth(1)).toHaveText(alice);
            await expect(scores.nth(1)).toHaveText(wholeNumber(game.mcq.points));
        });

        await test.step('US-ANG-008 CA-45: one detail row per question played, in order, with its type', async () => {
            await expect(page.getByTestId('detail-row-title')).toHaveText([game.mcq.title, game.speed.title, ...game.fillerTitles]);
            await expect(page.getByTestId('detail-row-type')).toHaveText(['MCQ', 'SPEED', ...game.fillerTitles.map(() => 'MCQ')]);
        });
    } finally {
        buzzers.forEach(buzzer => buzzer.close());
    }
});

// Une MCQ jouée jusqu'à sa correction : titre (US-ANG-008 CA-8), choix, deux votes faux, correction et sa carte « Réponse
// correcte » (CA-58). Chaque clic attend l'état qu'il produit.
async function playMcqNobodyFinds(page: Page, buzzers: FakeBuzzer[], title: string, wrongLetter: string): Promise<void> {
    await page.getByTestId('trigger-title').click();
    await expect(page.getByTestId('question-title')).toHaveText(title);
    await page.getByTestId('show-choices').click();
    await Promise.all(buzzers.map(buzzer => buzzer.waitFor('question_choices')));
    buzzers.forEach(buzzer => buzzer.answer(wrongLetter));
    await Promise.all(buzzers.map(buzzer => buzzer.waitFor('answer_received')));
    await page.getByTestId('correct').click();
    await expect(page.getByTestId('correct-banner')).toBeVisible();
}

// Le nombre seul, à frontière de mot : le texte qui l'entoure est libre.
function wholeNumber(value: number): RegExp {
    return new RegExp(String.raw`(^|\D)${value}(\D|$)`);
}
