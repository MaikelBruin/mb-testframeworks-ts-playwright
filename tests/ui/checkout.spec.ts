import { buildCustomer } from '../../src/data/customer-factory';
import { test, expect } from '../../src/fixtures';

const PRODUCT = 'Sauce Labs Backpack';

test.describe('checkout', { tag: '@ui' }, () => {
  test.beforeEach(async ({ inventoryPage }) => {
    await inventoryPage.goto();
  });

  test('adds a product to the cart', async ({ inventoryPage }) => {
    await inventoryPage.addToCart(PRODUCT);
    await expect(inventoryPage.cartBadge).toHaveText('1');
  });

  test(
    'completes checkout',
    { tag: '@smoke' },
    async ({ inventoryPage, cartPage, checkoutPage }) => {
      await inventoryPage.addToCart(PRODUCT);
      await inventoryPage.openCart();
      await expect(cartPage.items).toHaveCount(1);
      await cartPage.checkout();
      await checkoutPage.fillInformation(buildCustomer());
      await checkoutPage.finish();
      await expect(checkoutPage.completeHeader).toHaveText('Thank you for your order!');
    },
  );
});
