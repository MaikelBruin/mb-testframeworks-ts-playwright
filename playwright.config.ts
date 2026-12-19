import { defineConfig } from '@playwright/test';

/**
 * Tags excluded unless asked for: analyzer tests need a local service and
 * dev-utils tests are maintenance jobs. Override with EXCLUDE_TAGS (empty = none).
 */
const excludeTags = process.env.EXCLUDE_TAGS ?? '@petstore-analyzer|@dev-utils';

export default defineConfig({
  grepInvert: excludeTags ? new RegExp(excludeTags) : undefined,
  projects: [
    { name: 'unit', testDir: 'tests/unit' },
    { name: 'api', testDir: 'tests/api' },
  ],
});
