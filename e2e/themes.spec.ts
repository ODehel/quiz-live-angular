import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createTheme } from './hub';

// Créer, renommer et supprimer un thème contre le vrai hub (US-ANG-009 CA-5 à CA-20, hub US-004). La base peut contenir d'autres thèmes :
// les cartes se retrouvent par leur nom, qui porte le suffixe du passage, et le total se lit en différence.
test('creates, renames and deletes a theme against the real hub', async ({ page }) => {
    page.setDefaultTimeout(10_000);
    const run = randomUUID().slice(0, 8);
    const created = `E2E Créé ${run}`;
    const renamed = `E2E Renommé ${run}`;
    const taken = `E2E Pris ${run}`;
    const full = `E2E Plein ${run}`;
    await createTheme(taken);
    await createTheme(full, true);

    const card = (name: string) => page.getByTestId('theme-card').filter({ has: page.getByTestId('theme-name').getByText(name, { exact: true }) });
    const total = async () => Number.parseInt((await page.getByTestId('theme-total').textContent()) ?? '', 10);
    // Les écritures vers le hub (méthode, chemin, corps) et le nombre de lectures de la liste.
    const writes: string[] = [];
    let reads = 0;
    page.on('request', request => {
        const { pathname } = new URL(request.url());
        if (pathname !== '/api/v1/themes' && !pathname.startsWith('/api/v1/themes/')) return;
        if (request.method() === 'GET') {
            reads++;
        } else {
            writes.push(`${request.method()} ${pathname} ${request.postData() ?? ''}`.trim());
        }
    });
    // Les toasts restent quelques secondes : celui d'une étape précédente peut encore être là.
    const toast = (message: string) => page.getByTestId('toast-message').filter({ hasText: message });
    const field = page.getByTestId('name-field');
    const error = page.getByTestId('name-error');
    // Le champ reçoit le focus de la modale (cdkFocusInitial) après son ouverture : taper avant ferait coller la saisie au nom déjà présent
    // (« Créé x » + « CRÉÉ X » envoyé au hub). On n'écrit donc qu'une fois le champ ouvert, rempli du nom de la carte et focalisé.
    const openRenaming = async (name: string) => {
        await card(name).getByTestId('rename-theme').click();
        await expect(field).toHaveValue(name);
        await expect(field).toBeFocused();
    };

    await page.goto('/content/themes');
    await expect(card(taken)).toBeVisible();
    const before = await total();

    await test.step('CA-5, CA-20: "Nouveau thème" opens a dialog named by its title, the field focused, with its hint', async () => {
        await page.getByTestId('new-theme').click();
        await expect(page.getByRole('dialog', { name: 'Nouveau thème', exact: true })).toBeVisible();
        await expect(field).toBeFocused();
        await expect(page.getByTestId('name-hint')).toHaveText('3 à 40 caractères, commence par une majuscule.');
    });

    await test.step('CA-6: an invalid name shows its message and sends nothing', async () => {
        const submit = page.getByTestId('submit');
        await submit.click();
        await expect(error).toHaveText('Le nom est obligatoire');
        await field.fill('minuscule');
        await submit.click();
        await expect(error).toHaveText('Le nom doit commencer par une majuscule');
        await field.fill('Ab');
        await submit.click();
        await expect(error).toHaveText('Le nom doit faire entre 3 et 40 caractères');
        expect(writes).toEqual([]);
    });

    await test.step('CA-9: Escape closes the dialog without any call', async () => {
        await page.keyboard.press('Escape');
        await expect(field).toHaveCount(0);
        expect(writes).toEqual([]);
    });

    await test.step('CA-8: a name the hub already holds is refused in the dialog, which stays open', async () => {
        await page.getByTestId('new-theme').click();
        await field.fill(taken);
        await page.getByTestId('submit').click();
        await expect(error).toHaveText('Un thème porte déjà ce nom');
        await expect(field).toBeVisible();
        expect(writes).toEqual([`POST /api/v1/themes {"name":"${taken}"}`]);
    });

    await test.step('CA-7, CA-10: Enter sends a valid name trimmed, the list is read again and shows the new card and one more in the total', async () => {
        writes.length = 0;
        const readsBefore = reads;
        await field.fill(`  ${created}  `);
        await field.press('Enter');
        await expect(toast('Thème créé')).toHaveCount(1);
        await expect(field).toHaveCount(0);
        await expect(card(created)).toBeVisible();
        expect(writes).toEqual([`POST /api/v1/themes {"name":"${created}"}`]);
        expect(reads).toBe(readsBefore + 1);
        await expect(card(created).getByTestId('theme-created')).toHaveText(/^Créé le \d{2}\/\d{2}\/\d{4}$/);
        await expect.poll(total).toBe(before + 1);
    });

    await test.step('CA-11: the pencil opens the same dialog on the name of the card, the field focused', async () => {
        await card(created).hover();
        await card(created).getByTestId('rename-theme').click();
        await expect(page.getByRole('dialog', { name: 'Renommer le thème', exact: true })).toBeVisible();
        await expect(field).toHaveValue(created);
        await expect(field).toBeFocused();
        await expect(page.getByTestId('submit')).toHaveText('Enregistrer');
    });

    await test.step('CA-12: the validation of the creation applies to a renaming, with no call', async () => {
        writes.length = 0;
        await field.fill('');
        await page.getByTestId('submit').click();
        await expect(error).toHaveText('Le nom est obligatoire');
        await field.fill('minuscule');
        await page.getByTestId('submit').click();
        await expect(error).toHaveText('Le nom doit commencer par une majuscule');
        await field.fill('Ab');
        await page.getByTestId('submit').click();
        await expect(error).toHaveText('Le nom doit faire entre 3 et 40 caractères');
        expect(writes).toEqual([]);
    });

    await test.step('CA-16: Escape closes the dialog, the card keeps its name, with no call and no toast', async () => {
        await page.keyboard.press('Escape');
        await expect(field).toHaveCount(0);
        await expect(card(created)).toBeVisible();
        expect(writes).toEqual([]);
        await expect(toast('Thème renommé')).toHaveCount(0);
        await openRenaming(created);
    });

    await test.step('CA-13: the same name, whatever its case, closes the dialog without any call', async () => {
        writes.length = 0;
        await field.fill(created.toUpperCase());
        await page.getByTestId('submit').click();
        await expect(field).toHaveCount(0);
        expect(writes).toEqual([]);
        await expect(card(created)).toBeVisible();
    });

    await test.step('CA-15: the name of another theme is refused in the dialog', async () => {
        await openRenaming(created);
        await field.fill(taken);
        await page.getByTestId('submit').click();
        await expect(error).toHaveText('Un thème porte déjà ce nom');
        expect(writes).toHaveLength(1);
        expect(writes[0]).toMatch(new RegExp(`^PUT /api/v1/themes/.+ \\{"name":"${taken}"\\}$`));
    });

    await test.step('CA-14: another name, alone in the body, replaces the card in place without reading the list, marked as modified, the total unchanged', async () => {
        writes.length = 0;
        const readsBefore = reads;
        await field.fill(renamed);
        await page.getByTestId('submit').click();
        await expect(toast('Thème renommé')).toHaveCount(1);
        await expect(field).toHaveCount(0);
        await expect(card(renamed).getByTestId('theme-updated')).toHaveText(/^Modifié le \d{2}\/\d{2}\/\d{4}$/);
        await expect(card(created)).toHaveCount(0);
        expect(writes).toHaveLength(1);
        expect(writes[0]).toMatch(new RegExp(`^PUT /api/v1/themes/.+ \\{"name":"${renamed}"\\}$`));
        expect(reads).toBe(readsBefore);
        expect(await total()).toBe(before + 1);
    });

    await test.step('CA-17: giving up the confirmation sends nothing and keeps the card', async () => {
        writes.length = 0;
        await card(renamed).getByTestId('delete-theme').click();
        await expect(page.getByRole('dialog', { name: 'Supprimer le thème ?', exact: true })).toBeVisible();
        await expect(page.getByTestId('message')).toHaveText(`Le thème « ${renamed} » sera supprimé.`);
        await page.getByTestId('cancel').click();
        await expect(page.getByTestId('message')).toHaveCount(0);
        await expect(card(renamed)).toBeVisible();
        expect(writes).toEqual([]);
    });

    await test.step('CA-19: a theme that holds questions stays, and a toast says why', async () => {
        await card(full).getByTestId('delete-theme').click();
        await page.getByTestId('confirm').click();
        await expect(page.getByTestId('message')).toHaveCount(0);
        await expect(toast('Ce thème contient des questions — supprimez ou réaffectez-les d\'abord')).toHaveCount(1);
        await expect(card(full)).toBeVisible();
        expect(await total()).toBe(before + 1);
    });

    await test.step('CA-18: a confirmed deletion removes the card in place, without reading the list, and one from the total', async () => {
        const readsBefore = reads;
        await card(renamed).getByTestId('delete-theme').click();
        await page.getByTestId('confirm').click();
        await expect(toast('Thème supprimé')).toHaveCount(1);
        await expect(card(renamed)).toHaveCount(0);
        expect(await total()).toBe(before);
        expect(reads).toBe(readsBefore);
        // Le hub l'a vraiment supprimé : la liste relue ne le montre plus.
        await page.reload();
        await expect(card(taken)).toBeVisible();
        await expect(card(renamed)).toHaveCount(0);
    });
});
