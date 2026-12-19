import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import createClient from 'openapi-fetch';
import { createPlaywrightFetch } from '../../src/api/playwright-fetch';

let server: Server;
let baseUrl: string;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      if (req.method === 'GET' && req.url === '/json') {
        res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
      } else if (req.method === 'POST' && req.url === '/echo') {
        res.writeHead(200, { 'content-type': 'application/json' }).end(
          JSON.stringify({
            body: Buffer.concat(chunks).toString(),
            contentType: req.headers['content-type'],
          }),
        );
      } else if (req.method === 'DELETE' && req.url === '/empty') {
        res.writeHead(204).end();
      } else if (req.method === 'GET' && req.url === '/text') {
        res.writeHead(200, { 'content-type': 'text/plain' }).end('Pet deleted');
      } else {
        res
          .writeHead(404, { 'content-type': 'application/json' })
          .end('{"message":"Pet not found"}');
      }
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise<void>((done) => server.close(() => done()));
});

test.describe('createPlaywrightFetch', { tag: '@unit' }, () => {
  test('returns JSON bodies', async ({ request }) => {
    const res = await createPlaywrightFetch(request)(new Request(`${baseUrl}/json`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  test('sends method, headers and body', async ({ request }) => {
    const res = await createPlaywrightFetch(request)(
      new Request(`${baseUrl}/echo`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'mbtf-rex' }),
      }),
    );
    const echoed = await res.json();
    expect(JSON.parse(echoed.body)).toEqual({ name: 'mbtf-rex' });
    expect(echoed.contentType).toBe('application/json');
  });

  test('handles 204 without a body', async ({ request }) => {
    const res = await createPlaywrightFetch(request)(
      new Request(`${baseUrl}/empty`, { method: 'DELETE' }),
    );
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });

  test('handles text bodies', async ({ request }) => {
    const res = await createPlaywrightFetch(request)(new Request(`${baseUrl}/text`));
    expect(await res.text()).toBe('Pet deleted');
  });

  test('does not throw on 4xx', async ({ request }) => {
    const res = await createPlaywrightFetch(request)(new Request(`${baseUrl}/missing`));
    expect(res.status).toBe(404);
    expect(res.ok).toBe(false);
  });

  test('works with openapi-fetch end to end', async ({ request }) => {
    type Paths = {
      '/json': {
        get: { responses: { 200: { content: { 'application/json': { ok: boolean } } } } };
      };
    };
    const client = createClient<Paths>({ baseUrl, fetch: createPlaywrightFetch(request) });
    const { data } = await client.GET('/json');
    expect(data).toEqual({ ok: true });
  });
});
