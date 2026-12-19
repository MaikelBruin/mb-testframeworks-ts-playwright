import { config } from '../../src/config/env';
import { test, expect } from '../../src/fixtures';

test.describe('login', { tag: '@ui' }, () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('logs in with valid credentials', { tag: '@smoke' }, async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.login(config.ui.username, config.ui.password);
    await expect(page).toHaveURL(/\/inventory\.html$/);
  });

  test('shows an error for a locked out user', async ({ loginPage }) => {
    await loginPage.goto();
    await loginPage.login(config.ui.lockedOutUsername, config.ui.password);
    await expect(loginPage.error).toContainText('Sorry, this user has been locked out.');
  });
});
