import { config } from '../../../src/config/env';
import { buildPet } from '../../../src/data/pet-factory';
import { test, expect } from '../../../src/fixtures';

/**
 * Needs the Petstore Analyzer running locally (excluded by default and in CI):
 * https://github.com/MaikelBruin/mb-demo-applications-petstore-analyzer
 * Run with `npm run test:analyzer`.
 *
 * The analyzer and these tests both read the shared public Petstore, which other
 * users change at any time, so comparisons are polled until both sides agree.
 */
test.describe('petstore analyzer', { tag: ['@api', '@petstore-analyzer'] }, () => {
  test.beforeAll(async () => {
    const { baseUrl, timeoutMs } = config.petstoreAnalyzer;
    try {
      await fetch(`${baseUrl}/api/totals/available`, { signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      throw new Error(
        `Petstore Analyzer not reachable at ${baseUrl}. Start it from ` +
          'mb-demo-applications-petstore-analyzer with `mvn clean install spring-boot:run`.',
      );
    }
  });

  for (const tag of ['dog', 'cat']) {
    test(`total for tag "${tag}" matches the Petstore`, async ({ petstore, petstoreAnalyzer }) => {
      await expect
        .poll(async () => {
          const [fromPetstore, fromAnalyzer] = await Promise.all([
            petstore.GET('/pet/findByTags', { params: { query: { tags: [tag] } } }),
            petstoreAnalyzer.GET('/api/totals', { params: { query: { tag } } }),
          ]);
          return fromAnalyzer.data?.total === fromPetstore.data?.length;
        })
        .toBe(true);
    });
  }

  test('available total matches the Petstore', async ({ petstore, petstoreAnalyzer }) => {
    await expect
      .poll(async () => {
        const [fromPetstore, fromAnalyzer] = await Promise.all([
          petstore.GET('/pet/findByStatus', { params: { query: { status: 'available' } } }),
          petstoreAnalyzer.GET('/api/totals/available'),
        ]);
        return fromAnalyzer.data?.total === fromPetstore.data?.length;
      })
      .toBe(true);
  });

  test('reports available rats after a rat is added', async ({
    petstore,
    petstoreAnalyzer,
    trackPet,
  }) => {
    // The analyzer recognises rats by the exact tag name "rat" (or "rats").
    const rat = buildPet({ status: 'available', tags: [{ id: 1, name: 'rat' }] });
    trackPet(rat.id);
    await petstore.POST('/pet', { body: rat });

    const { data } = await petstoreAnalyzer.GET('/api/available/rats');
    expect(data?.hasAvailable).toBe(true);
  });
});
