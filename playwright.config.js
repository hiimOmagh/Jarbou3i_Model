import { defineConfig, devices } from '@playwright/test';

const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL?.trim();
const managedBaseURL = process.env.PLAYWRIGHT_MANAGED_BASE_URL?.trim();
const localBaseURL = 'http://127.0.0.1:4173';
const reuseLocalServer = process.env.PLAYWRIGHT_REUSE_SERVER === '1';
const DEFAULT_BROWSER_WORKERS = 4;
const workerOverride = Number.parseInt(process.env.PLAYWRIGHT_WORKERS || '', 10);
const workerCount = Number.isInteger(workerOverride) && workerOverride > 0
  ? workerOverride
  : DEFAULT_BROWSER_WORKERS;
const chromiumOnlyMatrix = '**/release-matrix.spec.js';

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: workerCount,
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }],
    ['json', { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_NAME || 'attempt-results/attempts.json' }]],
  webServer: externalBaseURL || managedBaseURL
    ? undefined
    : {
        command: 'node scripts/static-server.mjs',
        url: localBaseURL,
        reuseExistingServer: reuseLocalServer,
        timeout: 30_000
      },
  use: {
    baseURL: externalBaseURL || managedBaseURL || localBaseURL,
    // The app follows the browser language on a first visit; the suite pins Arabic, the old default.
    locale: 'ar',
    trace: 'retain-on-failure',
    // Every test starts past the first visit's route map, as a returning
    // visitor; tests/first-ride.spec.js covers the first visit itself.
    storageState: {
      cookies: [],
      origins: [{
        origin: new URL(externalBaseURL || managedBaseURL || localBaseURL).origin,
        localStorage: [{ name: 'jarbou3i-ride', value: 'seen' }]
      }]
    }
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: 'chromium' }
    },
    { name: 'firefox', testIgnore: chromiumOnlyMatrix, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testIgnore: chromiumOnlyMatrix, use: { ...devices['Desktop Safari'] } },
    {
      name: 'mobile-chrome',
      testIgnore: chromiumOnlyMatrix,
      use: { ...devices['Pixel 5'], channel: 'chromium' }
    }
  ]
});
