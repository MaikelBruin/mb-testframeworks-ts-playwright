import { test, expect } from '@playwright/test';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../../src/config/env';

const TST = {
  PETSTORE_BASE_URL: 'https://petstore3.swagger.io/api/v3',
  PETSTORE_TIMEOUT_MS: '20000',
  PETSTORE_ANALYZER_BASE_URL: 'http://localhost:8080',
  PETSTORE_ANALYZER_TIMEOUT_MS: '5000',
  UI_BASE_URL: 'https://www.saucedemo.com',
  UI_USERNAME: 'standard_user',
  UI_PASSWORD: 'secret_sauce',
  UI_LOCKED_OUT_USERNAME: 'locked_out_user',
};

function toEnvFile(values: Record<string, string>): string {
  return Object.entries(values)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
}

function makeProject(files: {
  tst?: Record<string, string>;
  acc?: Record<string, string>;
  local?: Record<string, string>;
}): string {
  const cwd = mkdtempSync(join(tmpdir(), 'mbtf-config-'));
  mkdirSync(join(cwd, 'environments'));
  if (files.tst) writeFileSync(join(cwd, 'environments', '.env.tst'), toEnvFile(files.tst));
  if (files.acc) writeFileSync(join(cwd, 'environments', '.env.acc'), toEnvFile(files.acc));
  if (files.local) writeFileSync(join(cwd, '.env.local'), toEnvFile(files.local));
  return cwd;
}

test.describe('config', { tag: '@unit' }, () => {
  test('loads tst values by default', () => {
    const config = loadConfig({ cwd: makeProject({ tst: TST }), processEnv: {} });
    expect(config.testEnv).toBe('tst');
    expect(config.petstore.baseUrl).toBe('https://petstore3.swagger.io/api/v3');
    expect(config.petstore.timeoutMs).toBe(20000);
    expect(config.ui.lockedOutUsername).toBe('locked_out_user');
  });

  test('TEST_ENV=acc selects .env.acc', () => {
    const cwd = makeProject({ tst: TST, acc: { ...TST, UI_BASE_URL: 'https://acc.example.com' } });
    const config = loadConfig({ cwd, processEnv: { TEST_ENV: 'acc' } });
    expect(config.testEnv).toBe('acc');
    expect(config.ui.baseUrl).toBe('https://acc.example.com');
  });

  test('.env.local overrides the environment file', () => {
    const cwd = makeProject({ tst: TST, local: { UI_PASSWORD: 'from-local' } });
    expect(loadConfig({ cwd, processEnv: {} }).ui.password).toBe('from-local');
  });

  test('process env overrides .env.local', () => {
    const cwd = makeProject({ tst: TST, local: { UI_PASSWORD: 'from-local' } });
    const config = loadConfig({ cwd, processEnv: { UI_PASSWORD: 'from-process' } });
    expect(config.ui.password).toBe('from-process');
  });

  test('TEST_ENV in .env.local selects that environment file', () => {
    const cwd = makeProject({
      tst: TST,
      acc: { ...TST, UI_BASE_URL: 'https://acc.example.com' },
      local: { TEST_ENV: 'acc' },
    });
    const config = loadConfig({ cwd, processEnv: {} });
    expect(config.testEnv).toBe('acc');
    expect(config.ui.baseUrl).toBe('https://acc.example.com');
  });

  test('isCI is true when CI is set', () => {
    const cwd = makeProject({ tst: TST });
    expect(loadConfig({ cwd, processEnv: { CI: 'true' } }).isCI).toBe(true);
    expect(loadConfig({ cwd, processEnv: {} }).isCI).toBe(false);
  });

  test('missing value names the variable and file', () => {
    const { UI_PASSWORD: _omitted, ...withoutPassword } = TST;
    const cwd = makeProject({ tst: withoutPassword });
    expect(() => loadConfig({ cwd, processEnv: {} })).toThrow(
      /UI_PASSWORD.*environments\/\.env\.tst/,
    );
  });

  test('invalid TEST_ENV is rejected', () => {
    const cwd = makeProject({ tst: TST });
    expect(() => loadConfig({ cwd, processEnv: { TEST_ENV: 'prod' } })).toThrow(
      /TEST_ENV.*tst \| acc/,
    );
  });

  test('non-numeric timeout is rejected', () => {
    const cwd = makeProject({ tst: { ...TST, PETSTORE_TIMEOUT_MS: 'soon' } });
    expect(() => loadConfig({ cwd, processEnv: {} })).toThrow(/PETSTORE_TIMEOUT_MS/);
  });
});
