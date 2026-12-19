import type { APIRequestContext } from '@playwright/test';
import type { FetchFn } from './clients';

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

/**
 * A `fetch` implementation backed by Playwright's APIRequestContext, so that
 * openapi-fetch clients show up in Playwright traces and reports and use
 * Playwright's timeouts.
 */
export function createPlaywrightFetch(
  request: APIRequestContext,
  opts: { timeoutMs?: number } = {},
): FetchFn {
  return async (input: Request): Promise<Response> => {
    const body = Buffer.from(await input.arrayBuffer());
    const response = await request.fetch(input.url, {
      method: input.method,
      headers: Object.fromEntries(input.headers),
      data: body.length > 0 ? body : undefined,
      timeout: opts.timeoutMs,
      failOnStatusCode: false,
    });

    const hasNoBody = NULL_BODY_STATUSES.has(response.status()) || input.method === 'HEAD';
    const headers = new Headers();
    for (const { name, value } of response.headersArray()) headers.append(name, value);

    return new Response(hasNoBody ? null : new Uint8Array(await response.body()), {
      status: response.status(),
      statusText: response.statusText(),
      headers,
    });
  };
}
