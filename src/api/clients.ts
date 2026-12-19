/**
 * Typed API clients. The types come from `src/api/generated/`, which
 * `npm run generate` builds from the specs in `openapi/`.
 *
 * To add an API: put its spec in `openapi/`, run `npm run generate`, add a
 * `create...Client` function below, a fixture in `src/fixtures/api-fixtures.ts`
 * and a base URL in `environments/.env.*`.
 */
import createClient, { type Client } from 'openapi-fetch';
import type {
  components as PetstoreComponents,
  paths as PetstorePaths,
} from './generated/petstore';

export type FetchFn = (input: Request) => Promise<Response>;

export type PetstoreClient = Client<PetstorePaths>;

export type Pet = PetstoreComponents['schemas']['Pet'];
export type Tag = PetstoreComponents['schemas']['Tag'];
export type PetStatus = NonNullable<Pet['status']>;

export function createPetstoreClient(opts: { baseUrl: string; fetch: FetchFn }): PetstoreClient {
  return createClient<PetstorePaths>({ baseUrl: opts.baseUrl, fetch: opts.fetch });
}
