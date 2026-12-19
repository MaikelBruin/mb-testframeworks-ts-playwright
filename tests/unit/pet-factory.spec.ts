import { test, expect } from '@playwright/test';
import { PET_NAME_PREFIX, buildPet } from '../../src/data/pet-factory';

test.describe('buildPet', { tag: '@unit' }, () => {
  test('names start with mbtf-', () => {
    expect(PET_NAME_PREFIX).toBe('mbtf-');
    expect(buildPet().name.startsWith('mbtf-')).toBe(true);
  });

  test('ids are unique across 100 pets', () => {
    const ids = Array.from({ length: 100 }, () => buildPet().id);
    expect(new Set(ids).size).toBe(100);
  });

  test('builds a valid available pet', () => {
    const pet = buildPet();
    expect(pet.status).toBe('available');
    expect(pet.photoUrls.length).toBeGreaterThanOrEqual(1);
    expect(pet.category?.name).toBeTruthy();
  });

  test('overrides win', () => {
    expect(buildPet({ status: 'sold' }).status).toBe('sold');
  });
});
