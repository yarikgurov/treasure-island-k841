import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 65_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'docs/evidence/playwright-report.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:7100',
    viewport: { width: 1366, height: 768 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: {width:1366,height:768} } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: {width:1366,height:768} } },
  ],
});
