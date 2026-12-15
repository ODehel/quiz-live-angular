import { defineConfig, devices } from '@playwright/test';

// Tests de bout en bout (`npm run e2e`) : l'application de développement (`ng serve`, proxy /api vers le hub) contre un vrai hub
// déjà démarré sur le port 3000 (voir le README). Une seule partie active par hub : les tests passent un par un.
const ci = process.env['CI'] !== undefined;

export default defineConfig({
    testDir: './e2e',
    workers: 1,
    forbidOnly: ci,
    reporter: ci ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: 'http://localhost:4200',
        trace: 'retain-on-failure',
        ...devices['Desktop Chrome'],
        // Taille des captures des maquettes (WORKFLOW.md).
        viewport: { width: 1440, height: 900 },
        // Un Chromium déjà installé, quand le téléchargement des navigateurs de Playwright est impossible.
        launchOptions: { executablePath: process.env['PLAYWRIGHT_CHROMIUM_EXECUTABLE'] },
    },
    webServer: {
        command: 'npx ng serve --port 4200',
        url: 'http://localhost:4200',
        reuseExistingServer: !ci,
        timeout: 180_000,
    },
});
