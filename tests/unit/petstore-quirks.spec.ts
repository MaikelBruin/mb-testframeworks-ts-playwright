import { test, expect } from '@playwright/test';
import { normalizePet } from '../../src/api/petstore-quirks';

test.describe('normalizePet', { tag: '@unit' }, () => {
  test('converts string tags to Tag objects', () => {
    const pet = normalizePet({ id: 1, name: 'x', photoUrls: [], tags: ['dog'] });
    expect(pet.tags).toEqual([{ name: 'dog' }]);
  });

  test('keeps object tags unchanged', () => {
    const pet = normalizePet({ id: 1, name: 'x', photoUrls: [], tags: [{ id: 3, name: 'cat' }] });
    expect(pet.tags).toEqual([{ id: 3, name: 'cat' }]);
  });
});
