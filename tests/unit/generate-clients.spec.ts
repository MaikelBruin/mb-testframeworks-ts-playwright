import { test, expect } from '@playwright/test';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GENERATED_BANNER, generateClients } from '../../scripts/generate-clients';

const MINIMAL_SPEC = join(import.meta.dirname, 'fixtures', 'minimal-spec.yaml');

function makeDirs(): { specDir: string; outDir: string } {
  const root = mkdtempSync(join(tmpdir(), 'mbtf-generate-'));
  const specDir = join(root, 'openapi');
  const outDir = join(root, 'out');
  mkdirSync(specDir); // outDir is created by the generator
  copyFileSync(MINIMAL_SPEC, join(specDir, 'minimal-spec.yaml'));
  return { specDir, outDir };
}

test.describe('generateClients', { tag: '@unit' }, () => {
  test('writes one d.ts per spec', async () => {
    const dirs = makeDirs();
    const written = await generateClients(dirs);
    expect(written).toEqual([join(dirs.outDir, 'minimal-spec.d.ts')]);
    expect(existsSync(join(dirs.outDir, 'minimal-spec.d.ts'))).toBe(true);
  });

  test('output starts with the generated banner', async () => {
    const dirs = makeDirs();
    const [file] = await generateClients(dirs);
    expect(readFileSync(file!, 'utf8').startsWith(GENERATED_BANNER)).toBe(true);
  });

  test('output contains the paths interface', async () => {
    const dirs = makeDirs();
    const [file] = await generateClients(dirs);
    const content = readFileSync(file!, 'utf8');
    expect(content).toMatch(/export interface paths/);
    expect(content).toMatch(/"\/ping"/);
  });

  test('ignores non-spec files', async () => {
    const dirs = makeDirs();
    writeFileSync(join(dirs.specDir, 'README.md'), '# not a spec');
    const written = await generateClients(dirs);
    expect(written).toHaveLength(1);
  });
});
