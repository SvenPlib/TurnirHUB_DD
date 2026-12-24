const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { defineConfig } = require('@playwright/test');
const { FRONTEND_URL, BACKEND_URL, databaseUrl } = require('./support/environment.cjs');

// Zavrnitev napačnega cilja že ob nalaganju, pred zagonom strežnikov.
databaseUrl();
const serverRunId = randomUUID();

module.exports = defineConfig({
  testDir: './tests',
  testMatch: '**/*.test.js',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  metadata: { serverRunId },
  globalTeardown: require.resolve('./support/stop-servers.cjs'),
  forbidOnly: Boolean(process.env.CI),
  timeout: 30_000,
  expect: { timeout: 10_000 },
  outputDir: path.join(__dirname, 'test-results'),
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(__dirname, 'playwright-report'), open: 'never' }],
    ['json', { outputFile: path.join(__dirname, 'reports/results.json') }],
  ],
  use: {
    baseURL: FRONTEND_URL,
    timezoneId: 'Europe/Ljubljana',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: [
    { command: 'node support/server.cjs backend', cwd: __dirname,
      url: `${BACKEND_URL}/api/health`, reuseExistingServer: false, timeout: 60_000,
      env: { E2E_SERVER_RUN_ID: serverRunId } },
    { command: 'node support/server.cjs frontend', cwd: __dirname,
      url: `${FRONTEND_URL}/prijava`, reuseExistingServer: false, timeout: 120_000,
      env: { E2E_SERVER_RUN_ID: serverRunId } },
  ],
});
