import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'dotenv';
import { z } from 'zod';

export type TestEnv = 'tst' | 'acc';

export interface Config {
  testEnv: TestEnv;
  isCI: boolean;
  petstore: { baseUrl: string; timeoutMs: number };
  petstoreAnalyzer: { baseUrl: string; timeoutMs: number };
  ui: { baseUrl: string; username: string; password: string; lockedOutUsername: string };
}

const TEST_ENVS = ['tst', 'acc'] as const;

const url = z.url();
const timeout = z.coerce.number().int().positive();
const text = z.string().min(1);

const schema = z.object({
  TEST_ENV: z.enum(TEST_ENVS),
  PETSTORE_BASE_URL: url,
  PETSTORE_TIMEOUT_MS: timeout,
  PETSTORE_ANALYZER_BASE_URL: url,
  PETSTORE_ANALYZER_TIMEOUT_MS: timeout,
  UI_BASE_URL: url,
  UI_USERNAME: text,
  UI_PASSWORD: text,
  UI_LOCKED_OUT_USERNAME: text,
});

function readEnvFile(path: string): Record<string, string> {
  return existsSync(path) ? parse(readFileSync(path)) : {};
}

function envFilePath(testEnv: string): string {
  return `environments/.env.${testEnv}`;
}

/**
 * Merges configuration sources. Precedence: real environment variables >
 * .env.local > environments/.env.<TEST_ENV>.
 */
export function resolveEnv(opts: {
  cwd: string;
  processEnv: NodeJS.ProcessEnv;
}): Record<string, string | undefined> {
  const local = readEnvFile(join(opts.cwd, '.env.local'));
  // TEST_ENV itself follows the same precedence, so it picks the file to read.
  const testEnv = opts.processEnv.TEST_ENV ?? local.TEST_ENV ?? 'tst';
  return {
    ...readEnvFile(join(opts.cwd, envFilePath(testEnv))),
    ...local,
    ...opts.processEnv,
    TEST_ENV: testEnv,
  };
}

export function loadConfig(opts: { cwd?: string; processEnv?: NodeJS.ProcessEnv } = {}): Config {
  const processEnv = opts.processEnv ?? process.env;
  const env = resolveEnv({ cwd: opts.cwd ?? process.cwd(), processEnv });
  const result = schema.safeParse(env);

  if (!result.success) {
    const file = envFilePath(env.TEST_ENV ?? 'tst');
    const problems = result.error.issues.map((issue) => {
      const name = String(issue.path[0]);
      if (name === 'TEST_ENV') {
        return `- TEST_ENV must be one of ${TEST_ENVS.join(' | ')} (got "${env.TEST_ENV}")`;
      }
      const reason = env[name] === undefined ? 'is missing' : `is invalid: ${issue.message}`;
      return `- ${name} ${reason}. Set it in ${file}, .env.local or the environment.`;
    });
    throw new Error(`Invalid test configuration:\n${problems.join('\n')}`);
  }

  const v = result.data;
  return {
    testEnv: v.TEST_ENV,
    isCI: Boolean(processEnv.CI),
    petstore: { baseUrl: v.PETSTORE_BASE_URL, timeoutMs: v.PETSTORE_TIMEOUT_MS },
    petstoreAnalyzer: {
      baseUrl: v.PETSTORE_ANALYZER_BASE_URL,
      timeoutMs: v.PETSTORE_ANALYZER_TIMEOUT_MS,
    },
    ui: {
      baseUrl: v.UI_BASE_URL,
      username: v.UI_USERNAME,
      password: v.UI_PASSWORD,
      lockedOutUsername: v.UI_LOCKED_OUT_USERNAME,
    },
  };
}

export const config: Config = loadConfig();
