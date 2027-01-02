import { expect, test } from '@playwright/test';
import packageJson from '../package.json' with { type: 'json' };
import { HUB_HEALTH_URL } from './hub';

// Les deux versions de la pastille de la barre du haut, contre le vrai hub (US-ANG-002 CA-25 et CA-42).
test('names the version of the hub, then the version of the app', async ({ page }) => {
    const { version: hubVersion } = await (await fetch(HUB_HEALTH_URL)).json() as { version: string };

    await page.goto('/dashboard');

    await expect(page.getByTestId('hub-version')).toHaveText(`· hub v${hubVersion}`);
    await expect(page.getByTestId('app-version')).toHaveText(`· app v${packageJson.version}`);
});
