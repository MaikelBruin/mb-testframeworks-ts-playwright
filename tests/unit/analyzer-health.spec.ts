import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { assertAnalyzerReachable } from '../../src/api/analyzer-health';

async function startServer(status: number, body: string): Promise<{ server: Server; url: string }> {
  const server = createServer((_req, res) => res.writeHead(status).end(body));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

test.describe('assertAnalyzerReachable', { tag: '@unit' }, () => {
  test('passes when the analyzer answers', async () => {
    const { server, url } = await startServer(200, '{"total":3}');
    await expect(assertAnalyzerReachable(url, 2000)).resolves.toBeUndefined();
    server.close();
  });

  test('fails with a clear message when another app answers', async () => {
    const { server, url } = await startServer(404, 'Not Found');
    await expect(assertAnalyzerReachable(url, 2000)).rejects.toThrow(
      /Petstore Analyzer not reachable/,
    );
    server.close();
  });

  test('fails with a clear message when nothing listens', async () => {
    const { server, url } = await startServer(200, '{}');
    await new Promise<void>((done) => server.close(() => done()));
    await expect(assertAnalyzerReachable(url, 2000)).rejects.toThrow(/spring-boot:run/);
  });
});
