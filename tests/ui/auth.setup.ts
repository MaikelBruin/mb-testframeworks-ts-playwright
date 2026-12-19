import { test as setup, expect } from '../../src/fixtures';
import { config } from '../../src/config/env';
import { STORAGE_STATE } from '../../src/config/paths';

setup('log in as the standard user', { tag: '@ui' }, async ({ page, loginPage }) => {
  await loginPage.goto();
  await loginPage.login(config.ui.username, config.ui.password);
  await expect(page).toHaveURL(/\/inventory\.html$/);
  await page.context().storageState({ path: STORAGE_STATE });
});
