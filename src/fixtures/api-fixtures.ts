import { test as base } from '@playwright/test';
import {
  createPetstoreAnalyzerClient,
  createPetstoreClient,
  type PetstoreAnalyzerClient,
  type PetstoreClient,
} from '../api/clients';
import { createPlaywrightFetch } from '../api/playwright-fetch';
import { config } from '../config/env';

export type ApiFixtures = {
  /** Typed client for the Swagger Petstore v3. */
  petstore: PetstoreClient;
  /** Typed client for the Petstore Analyzer (local only). */
  petstoreAnalyzer: PetstoreAnalyzerClient;
  /** Registers a pet id to delete after the test, whatever its outcome. */
  trackPet: (id: number) => void;
};

export const test = base.extend<ApiFixtures>({
  petstore: async ({ request }, use) => {
    await use(
      createPetstoreClient({
        baseUrl: config.petstore.baseUrl,
        fetch: createPlaywrightFetch(request, { timeoutMs: config.petstore.timeoutMs }),
      }),
    );
  },

  petstoreAnalyzer: async ({ request }, use) => {
    await use(
      createPetstoreAnalyzerClient({
        baseUrl: config.petstoreAnalyzer.baseUrl,
        fetch: createPlaywrightFetch(request, { timeoutMs: config.petstoreAnalyzer.timeoutMs }),
      }),
    );
  },

  trackPet: async ({ petstore }, use) => {
    const ids = new Set<number>();
    await use((id) => ids.add(id));
    for (const petId of ids) {
      // The Petstore answers DELETE with a plain-text body; a 404 means already gone.
      await petstore.DELETE('/pet/{petId}', { params: { path: { petId } }, parseAs: 'text' });
    }
  },
});
