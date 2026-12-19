import { randomUUID } from 'node:crypto';
import { normalizePet } from '../../../src/api/petstore-quirks';
import { buildPet } from '../../../src/data/pet-factory';
import { test, expect } from '../../../src/fixtures';

test.describe('pet', { tag: ['@api', '@petstore'] }, () => {
  test(
    'creates, reads, updates and deletes a pet',
    { tag: '@smoke' },
    async ({ petstore, trackPet }) => {
      const pet = buildPet();
      trackPet(pet.id);
      const petId = pet.id;

      const created = await petstore.POST('/pet', { body: pet });
      expect(created.response.status).toBe(200);
      expect(created.data?.name).toBe(pet.name);

      const read = await petstore.GET('/pet/{petId}', { params: { path: { petId } } });
      expect(read.data?.id).toBe(petId);

      const updated = await petstore.PUT('/pet', { body: { ...pet, status: 'sold' } });
      expect(updated.data?.status).toBe('sold');

      const deleted = await petstore.DELETE('/pet/{petId}', {
        params: { path: { petId } },
        parseAs: 'text',
      });
      expect(deleted.response.status).toBe(200);

      const gone = await petstore.GET('/pet/{petId}', { params: { path: { petId } } });
      expect(gone.response.status).toBe(404);
    },
  );

  test('finds a created pet by status', async ({ petstore, trackPet }) => {
    const pet = buildPet({ status: 'pending' });
    trackPet(pet.id);
    const created = await petstore.POST('/pet', { body: pet });
    expect(created.response.status).toBe(200);

    const { data } = await petstore.GET('/pet/findByStatus', {
      params: { query: { status: 'pending' } },
    });
    const ids = (data ?? []).map((raw) => normalizePet(raw).id);
    expect(ids).toContain(pet.id);
  });

  test('finds a created pet by tag', async ({ petstore, trackPet }) => {
    const tag = `mbtf-${randomUUID()}`;
    const pet = buildPet({ tags: [{ id: 1, name: tag }] });
    trackPet(pet.id);
    const created = await petstore.POST('/pet', { body: pet });
    expect(created.response.status).toBe(200);

    const { data } = await petstore.GET('/pet/findByTags', {
      params: { query: { tags: [tag] } },
    });
    expect((data ?? []).map((raw) => normalizePet(raw).id)).toContain(pet.id);
  });

  test('returns 404 for an unknown pet id', async ({ petstore }) => {
    const { response } = await petstore.GET('/pet/{petId}', {
      params: { path: { petId: buildPet().id } },
    });
    expect(response.status).toBe(404);
  });
});
