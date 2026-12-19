import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';

/** Lists the tests an npm script would run, without running them. */
function listTests(script: string, args: string[] = [], env: Record<string, string> = {}): string {
  return execFileSync('npm', ['run', '--silent', script, '--', ...args, '--list'], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

test.describe('tag scripts', { tag: '@unit' }, () => {
  test('test:petstore never selects analyzer tests', () => {
    const listed = listTests('test:petstore', [], { EXCLUDE_TAGS: '' });
    expect(listed).toContain('petstore/pet.spec.ts');
    expect(listed).not.toContain('analyzer.spec.ts');
  });

  test('test:tags can select tags that are excluded by default', () => {
    expect(listTests('test:tags', ['@dev-utils'])).toContain(
      'deletes pets created by this framework',
    );
  });
});
