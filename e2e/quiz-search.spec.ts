import { expect, test } from '@playwright/test';
import { createQuizSearchBank } from './hub';

// La recherche d'un quiz par son nom et les badges de niveau de ses cartes, contre le vrai hub (US-ANG-004 CA-3, CA-5, CA-6 ; hub US-008 CA-18).
// Le hub filtre : insensible à la casse, « contient ». Les noms portent le suffixe du passage, la base peut contenir d'autres quiz.
test('searches the quizzes by name against the real hub', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const bank = await createQuizSearchBank();
    const names = page.getByTestId('quiz-name');
    const search = page.getByTestId('quiz-search');
    const namedRequests: { name: string | null; at: number }[] = [];
    page.on('request', request => {
        const url = new URL(request.url());
        if (request.method() === 'GET' && url.pathname === '/api/v1/quizzes') {
            namedRequests.push({ name: url.searchParams.get('name'), at: Date.now() });
        }
    });
    const shownNames = async () => (await names.allTextContents()).filter(name => name.includes(bank.run)).sort();

    await page.goto('/content/quizzes');
    // Les trois quiz du passage sont d'abord là, sans recherche : la liste ne bougera plus avant la première frappe.
    await expect.poll(shownNames).toEqual([bank.oceans, bank.volcans, bank.volcansBis].sort());

    await test.step('CA-5: typing sends one request, about 300 ms after the last keystroke, and lists the quizzes holding the text whatever its case', async () => {
        namedRequests.length = 0;
        await search.pressSequentially(`${bank.run} volcans`.toUpperCase());
        const lastKeystroke = Date.now();
        await expect.poll(shownNames).toEqual([bank.volcans, bank.volcansBis].sort());
        expect(namedRequests).toEqual([{ name: `${bank.run} volcans`.toUpperCase(), at: expect.any(Number) }]);
        // Le délai de la saisie (une frappe vite enchaînée ne part pas seule) : ni avant 250 ms, ni bien après.
        expect(namedRequests[0].at - lastKeystroke).toBeGreaterThanOrEqual(250);
        expect(namedRequests[0].at - lastKeystroke).toBeLessThan(2_000);
    });

    await test.step('CA-5: the text is trimmed before it is sent', async () => {
        namedRequests.length = 0;
        await search.fill(`  ${bank.run} océans  `);
        await expect.poll(shownNames).toEqual([bank.oceans]);
        expect(namedRequests.map(({ name }) => name)).toEqual([`${bank.run} océans`]);
    });

    await test.step('CA-3: the card shows the questions of the quiz by level, in order, a type named only when it has questions', async () => {
        const levels = page.getByTestId('quiz-card').filter({ hasText: bank.oceans }).getByTestId('quiz-level');
        await expect(levels).toHaveText(['N1 · 7 MCQ', 'N3 · 1 MCQ · 2 SPEED']);
        await expect(page.getByTestId('quiz-card').filter({ hasText: bank.oceans }).getByTestId('quiz-questions')).toHaveText('10 questions');
    });

    await test.step('CA-5: a text that matches nothing says so', async () => {
        await search.fill(`${bank.run} introuvable`);
        await expect(page.getByTestId('quizzes-empty')).toHaveText('Aucun quiz ne correspond à cette recherche.');
        await expect(page.getByTestId('quiz-total')).toHaveText('0 au total');
        await expect(names).toHaveCount(0);
    });

    await test.step('CA-5: emptying the field by hand asks for the list without the name', async () => {
        namedRequests.length = 0;
        await search.fill('');
        await expect.poll(shownNames).toEqual([bank.oceans, bank.volcans, bank.volcansBis].sort());
        expect(namedRequests.map(({ name }) => name)).toEqual([null]);
    });

    await test.step('CA-6: "Réinitialiser" empties the field and asks for the list without the name', async () => {
        await search.fill(`${bank.run} introuvable`);
        await expect(page.getByTestId('quizzes-empty')).toBeVisible();
        namedRequests.length = 0;
        await page.getByTestId('quiz-search-reset').click();
        await expect(search).toHaveValue('');
        await expect(page.getByTestId('quizzes-empty')).toHaveCount(0);
        await expect.poll(shownNames).toEqual([bank.oceans, bank.volcans, bank.volcansBis].sort());
        expect(namedRequests.map(({ name }) => name)).toEqual([null]);
    });

    await test.step('CA-6: "Réinitialiser" acts at once and drops a keystroke still waiting', async () => {
        namedRequests.length = 0;
        await search.pressSequentially('Volc');
        const clicked = Date.now();
        await page.getByTestId('quiz-search-reset').click();
        await expect.poll(() => namedRequests.length).toBe(1);
        expect(namedRequests[0].name).toBeNull();
        expect(namedRequests[0].at - clicked).toBeLessThan(250);
        // La frappe abandonnée ne part pas à son tour, passé son délai.
        await page.waitForTimeout(600);
        expect(namedRequests.map(({ name }) => name)).toEqual([null]);
        await expect(search).toHaveValue('');
    });
});
