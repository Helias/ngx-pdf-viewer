import { defineConfig, devices } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

import { DEMO_PORT, DEMO_URL, HARNESS_PORT, HARNESS_URL } from './e2e/paths';

const isCI = !!process.env['CI'];

const testDir = defineBddConfig({
  features: 'e2e/features/*.feature',
  steps: 'e2e/steps/*.ts',
  featuresRoot: 'e2e/features',
});

export default defineConfig({
  testDir,
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI
    ? [['list'], ['html', { open: 'never' }], ['github']]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1280, height: 800 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: `npx ng serve e2e-harness --port ${HARNESS_PORT}`,
      url: HARNESS_URL,
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
    {
      command: `npx ng serve --port ${DEMO_PORT}`,
      url: DEMO_URL,
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
  ],
});
