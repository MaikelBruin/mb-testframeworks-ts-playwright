/**
 * Fails fast when the Petstore Analyzer is not running at `baseUrl`, or when a
 * different app answers there (port 8080 is popular), instead of letting the
 * tests time out with unclear errors.
 */
export async function assertAnalyzerReachable(baseUrl: string, timeoutMs: number): Promise<void> {
  const notReachable = (reason: string) =>
    new Error(
      `Petstore Analyzer not reachable at ${baseUrl} (${reason}). Start it from ` +
        'mb-demo-applications-petstore-analyzer with `mvn clean install spring-boot:run`.',
    );

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/totals/available`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw notReachable(error instanceof Error ? error.message : String(error));
  }
  if (!response.ok) throw notReachable(`GET /api/totals/available returned ${response.status}`);
}
