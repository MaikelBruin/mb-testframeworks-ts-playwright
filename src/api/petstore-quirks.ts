import type { Pet, Tag } from './clients';

/**
 * Known quirk of the public Petstore (https://petstore3.swagger.io): other users
 * create pets with plain string tags (`"tags": ["dog"]`), which violates its own
 * spec (`Tag` objects). Run list responses through this before using tags.
 */
export function normalizePet(raw: unknown): Pet {
  const pet = raw as Pet & { tags?: (Tag | string)[] };
  if (!pet.tags) return pet;
  return {
    ...pet,
    tags: pet.tags.map((tag) => (typeof tag === 'string' ? { name: tag } : tag)),
  };
}
