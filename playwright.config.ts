import { defineConfig, devices } from '@playwright/test';
import { config } from './src/config/env';
import { STORAGE_STATE } from './src/config/paths';

/**
 * Tags excluded unless asked for: analyzer tests need a local service and
 * dev-utils tests are maintenance jobs. Override with EXCLUDE_TAGS (empty = none).
 */
const excludeTags = process.env.EXCLUDE_TAGS ?? '@petstore-analyzer|@dev-utils';

export default defineConfig({
  forbidOnly: config.isCI,
  retries: config.isCI ? 2 : 0, // the public Petstore is shared and occasionally flaky
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['junit', { outputFile: 'reports/junit.xml' }],
    ['allure-playwright', { resultsDir: 'allure-results' }],
  ],
  grepInvert: excludeTags ? new RegExp(excludeTags) : undefined,
  use: {
    testIdAttribute: 'data-test',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'unit', testDir: 'tests/unit' },
    { name: 'api', testDir: 'tests/api' },
    {
      name: 'setup',
      testDir: 'tests/ui',
      testMatch: /.*\.setup\.ts/,
      use: { baseURL: config.ui.baseUrl },
    },
    {
      name: 'ui-chromium',
      testDir: 'tests/ui',
      testIgnore: /.*\.setup\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: config.ui.baseUrl,
        storageState: STORAGE_STATE,
      },
    },
  ],
});
