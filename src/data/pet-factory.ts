import { faker } from '@faker-js/faker';
import type { Pet } from '../api/clients';

/** Every pet created by this framework carries this prefix, so cleanup can find it. */
export const PET_NAME_PREFIX = 'mbtf-';

export type TestPet = Pet & { id: number };

export function buildPet(overrides: Partial<Pet> = {}): TestPet {
  return {
    id: faker.number.int({ min: 1_000_000_000, max: 9_000_000_000 }),
    name: `${PET_NAME_PREFIX}${faker.animal.petName().toLowerCase().replace(/\s+/g, '-')}`,
    category: { id: 1, name: 'Dogs' },
    photoUrls: [faker.image.url()],
    tags: [{ id: 1, name: 'mbtf' }],
    status: 'available',
    ...overrides,
  } as TestPet;
}
