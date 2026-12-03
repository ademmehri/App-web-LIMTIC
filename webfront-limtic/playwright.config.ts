import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout LIMTIC (docs/tests/rapport-e2e.md).
 * Prérequis : back sur :8080 (base limtic_e2e), `ng serve --configuration e2e` sur :4200,
 * bouchon Turnstile sur :8099 (e2e/stubs/turnstile-stub.mjs), Ollama sur :11434.
 * Les parcours s'enchaînent dans l'ordre des fichiers (a- … i-) : les données de l'un servent au suivant.
 */
export default defineConfig({
  testDir: './e2e/scenarios',
  globalSetup: './e2e/fixtures/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4200',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    viewport: { width: 1366, height: 800 },
    locale: 'fr-FR',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 800 } } }],
});
