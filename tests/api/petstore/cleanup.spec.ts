import type { PetStatus, PetstoreClient } from '../../../src/api/clients';
import { normalizePet } from '../../../src/api/petstore-quirks';
import { PET_NAME_PREFIX } from '../../../src/data/pet-factory';
import { test, expect } from '../../../src/fixtures';

const STATUSES: PetStatus[] = ['available', 'pending', 'sold'];

async function findFrameworkPetIds(petstore: PetstoreClient): Promise<number[]> {
  const ids = new Set<number>();
  for (const status of STATUSES) {
    const { data } = await petstore.GET('/pet/findByStatus', { params: { query: { status } } });
    for (const pet of (data ?? []).map(normalizePet)) {
      if (pet.id !== undefined && pet.name?.startsWith(PET_NAME_PREFIX)) ids.add(pet.id);
    }
  }
  return [...ids];
}

/**
 * Maintenance job, not part of the regression suite. Deletes only pets created
 * by this framework (name prefix), never other users' data on the public Petstore.
 */
test.describe('cleanup', { tag: ['@api', '@petstore', '@dev-utils'] }, () => {
  test('deletes pets created by this framework', async ({ petstore }) => {
    for (const petId of await findFrameworkPetIds(petstore)) {
      await petstore.DELETE('/pet/{petId}', { params: { path: { petId } }, parseAs: 'text' });
    }

    expect(await findFrameworkPetIds(petstore)).toEqual([]);
  });
});
