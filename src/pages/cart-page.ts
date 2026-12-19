import type { Locator, Page } from '@playwright/test';

export class CartPage {
  readonly items: Locator;

  constructor(private readonly page: Page) {
    this.items = page.getByTestId('inventory-item');
  }

  async checkout(): Promise<void> {
    await this.page.getByTestId('checkout').click();
  }
}
