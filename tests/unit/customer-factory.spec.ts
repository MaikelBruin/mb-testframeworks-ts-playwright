import { test, expect } from '@playwright/test';
import { buildCustomer } from '../../src/data/customer-factory';

test.describe('buildCustomer', { tag: '@unit' }, () => {
  test('builds a complete customer', () => {
    const customer = buildCustomer();
    expect(customer.firstName).not.toBe('');
    expect(customer.lastName).not.toBe('');
    expect(customer.postalCode).not.toBe('');
  });

  test('overrides win', () => {
    expect(buildCustomer({ postalCode: '1234 AB' }).postalCode).toBe('1234 AB');
  });
});
