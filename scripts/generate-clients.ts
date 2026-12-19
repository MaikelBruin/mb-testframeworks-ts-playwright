/**
 * Generates type-only API clients for every OpenAPI spec in `openapi/`.
 *
 * Output goes to `src/api/generated/<spec-name>.d.ts`. That folder is
 * git-ignored: the specs are the source of truth, the types are build output.
 * Runs automatically on `npm ci` (postinstall) and before typecheck and lint.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';

export const GENERATED_BANNER = '// GENERATED — DO NOT EDIT. Regenerate with `npm run generate`.\n';

const SPEC_EXTENSIONS = new Set(['.json', '.yaml', '.yml']);

export async function generateClients(opts: {
  specDir: string;
  outDir: string;
}): Promise<string[]> {
  const specs = readdirSync(opts.specDir)
    .filter((file) => SPEC_EXTENSIONS.has(extname(file)))
    .sort();

  mkdirSync(opts.outDir, { recursive: true });

  const written: string[] = [];
  for (const spec of specs) {
    const ast = await openapiTS(pathToFileURL(resolve(opts.specDir, spec)));
    const outFile = join(opts.outDir, `${basename(spec, extname(spec))}.d.ts`);
    writeFileSync(outFile, GENERATED_BANNER + astToString(ast));
    written.push(outFile);
  }
  return written;
}

const isEntryPoint = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  const written = await generateClients({ specDir: 'openapi', outDir: 'src/api/generated' });
  console.log(
    `Generated ${written.length} API client(s):\n${written.map((f) => `  ${f}`).join('\n')}`,
  );
}
