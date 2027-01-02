import { expect, test } from '@playwright/test';
import { servedFingerprint } from './hub-certificate';
import { installFakeBluetooth, offerBuzzer, removeBluetooth, seenByTheBuzzers } from './fake-web-bluetooth';

// « Buzzers › Ajouter » (US-ANG-012) contre un faux `navigator.bluetooth` qui joue le contrat de US-FW-024 : aucun vrai buzzer,
// le contrôle avec quatre vraies cartes a été joué à la main (décision #342). Le vrai hub ouvre la session de l'application et publie
// l'empreinte que chaque buzzer reçoit (US-ANG-013).
const SAVED = '{"saved":true}';

test.describe('adding buzzers over Bluetooth', () => {
    test('gives the Wi-Fi of the box to two buzzers, the second one new, and lists them', async ({ page }) => {
        const hubFingerprint = await servedFingerprint();
        await installFakeBluetooth(page, { name: 'BuzzOLive-6AC1', identity: '{"account":"quiz_buzzer_03"}', reply: SAVED });

        await test.step('US-ANG-012 CA-1, CA-3: the sidebar leads to the page, under « Buzzers »', async () => {
            await page.goto('/dashboard');
            await expect(page.getByTestId('connection-label')).toHaveText('Connecté');
            await page.getByTestId('nav-buzzer-add').click();
            await expect(page).toHaveURL(/\/buzzers\/add$/);
            await expect(page.getByTestId('breadcrumb-item')).toHaveText(['Accueil', 'Buzzers', 'Ajouter']);
            await expect(page.getByTestId('buzzer-add-title')).toHaveText('Ajouter un buzzer');
        });

        await test.step('US-ANG-012 CA-7: a Wi-Fi password out of its bounds asks nothing of the browser', async () => {
            await page.getByTestId('wifi-ssid').fill('Livebox-7A3C');
            await page.getByTestId('wifi-password').fill('court');
            await page.getByTestId('choose-buzzer').click();
            await expect(page.locator('#wifi-password-error')).toHaveText('Le mot de passe du Wi-Fi doit faire de 8 à 63 octets');
            expect((await seenByTheBuzzers(page)).calls).toEqual([]);
        });

        await test.step('US-ANG-012 CA-9, CA-11, CA-13, US-ANG-013 CA-1, CA-5: the first buzzer receives the Wi-Fi and the fingerprint of the certificate the hub serves, and restarts', async () => {
            await page.getByTestId('wifi-password').fill('mot-de-passe-box');
            await page.getByTestId('choose-buzzer').click();
            await expect(page.getByTestId('buzzer-row')).toHaveCount(1);
            await expect(page.getByTestId('buzzer-name')).toHaveText(['BuzzOLive-6AC1']);
            await expect(page.getByTestId('buzzer-account')).toHaveText(['quiz_buzzer_03']);
            await expect(page.getByTestId('buzzer-state')).toHaveText(['Enregistré, il redémarre']);
            expect(await seenByTheBuzzers(page)).toEqual({
                calls: [
                    'requestDevice {"filters":[{"services":["17ace2bd-4c65-40e8-a56d-1dd6de2d238e"]}]}',
                    'connect', 'read identity', 'start notifications', 'write configuration', 'disconnect',
                ],
                writes: [{ wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe-box', hubFingerprint }],
            });
        });

        await test.step('US-ANG-012 CA-12: a new buzzer without an account gets nothing, and the account is asked for', async () => {
            await offerBuzzer(page, { name: 'BuzzOLive-3F08', identity: '{"account":null}', reply: SAVED });
            await page.getByTestId('choose-buzzer').click();
            await expect(page.getByTestId('missing-account')).toBeVisible();
            await expect(page.getByTestId('account-toggle')).toHaveAttribute('aria-expanded', 'true');
            expect((await seenByTheBuzzers(page)).writes).toHaveLength(1);
        });

        await test.step('US-ANG-012 CA-5, CA-11, CA-13, CA-16, US-ANG-013 CA-8: with its account, the new buzzer is configured, the Wi-Fi kept in the fields', async () => {
            await page.getByTestId('account-name').fill('quiz_buzzer_07');
            await page.getByTestId('account-password').fill('buzz-07-password');
            await page.getByTestId('choose-buzzer').click();
            await expect(page.getByTestId('buzzer-name')).toHaveText(['BuzzOLive-6AC1', 'BuzzOLive-3F08']);
            await expect(page.getByTestId('buzzer-account')).toHaveText(['quiz_buzzer_03', 'quiz_buzzer_07']);
            await expect(page.getByTestId('missing-account')).toHaveCount(0);
            expect((await seenByTheBuzzers(page)).writes.at(-1)).toEqual({
                wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe-box', accountName: 'quiz_buzzer_07', accountPassword: 'buzz-07-password', hubFingerprint,
            });
            await expect(page.getByTestId('wifi-ssid')).toHaveValue('Livebox-7A3C');
            expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
        });

        await test.step('US-ANG-012 CA-6, CA-11: folding the account clears it, and the next buzzer receives the Wi-Fi alone', async () => {
            await page.getByTestId('account-toggle').click();
            await expect(page.getByTestId('account-toggle')).toHaveAttribute('aria-expanded', 'false');
            await offerBuzzer(page, { name: 'BuzzOLive-B2E7', identity: '{"account":"quiz_buzzer_04"}', reply: SAVED });
            await page.getByTestId('choose-buzzer').click();
            await expect(page.getByTestId('buzzer-account')).toHaveText(['quiz_buzzer_03', 'quiz_buzzer_07', 'quiz_buzzer_04']);
            expect((await seenByTheBuzzers(page)).writes.at(-1)).toEqual({ wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe-box', hubFingerprint });
        });

        await test.step('US-ANG-012 CA-18, CA-19: the character chosen is written after the fingerprint, and kept for the next buzzer', async () => {
            await expect(page.getByTestId('character-unchanged')).toHaveAttribute('aria-pressed', 'true');
            await page.getByTestId('character-female').click();
            await expect(page.getByTestId('character-female')).toHaveAttribute('aria-pressed', 'true');
            await offerBuzzer(page, { name: 'BuzzOLive-C0DE', identity: '{"account":"quiz_buzzer_06"}', reply: SAVED });
            await page.getByTestId('choose-buzzer').click();
            await expect(page.getByTestId('buzzer-name')).toHaveText(['BuzzOLive-6AC1', 'BuzzOLive-3F08', 'BuzzOLive-B2E7', 'BuzzOLive-C0DE']);
            const written = (await seenByTheBuzzers(page)).writes.at(-1);
            expect(written).toEqual({ wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe-box', hubFingerprint, character: 'female' });
            expect(Object.keys(written as object).at(-1)).toBe('character');
            await page.getByTestId('character-unchanged').click();
        });

        await test.step('US-ANG-012 CA-14: a buzzer that refuses the Wi-Fi password is listed with the refused field', async () => {
            await offerBuzzer(page, { name: 'BuzzOLive-91D4', identity: '{"account":"quiz_buzzer_05"}', reply: '{"invalid":["wifiPassword"]}' });
            await page.getByTestId('choose-buzzer').click();
            await expect(page.getByTestId('buzzer-state')).toHaveText(['Enregistré, il redémarre', 'Enregistré, il redémarre', 'Enregistré, il redémarre', 'Enregistré, il redémarre', 'Refusé : mot de passe du Wi-Fi']);
        });
    });

    test('US-ANG-012 CA-17: explains why a browser without Web Bluetooth cannot choose a buzzer', async ({ page }) => {
        await removeBluetooth(page);
        await page.goto('/buzzers/add');

        await expect(page.getByTestId('choose-buzzer')).toBeDisabled();
        await expect(page.getByTestId('bluetooth-unavailable'))
            .toHaveText('Le Bluetooth n\'est pas disponible dans ce navigateur. Ouvrez Buzz’O’Live dans Chrome ou Edge, à l’adresse http://localhost sur le PC du hub.');
    });
});
