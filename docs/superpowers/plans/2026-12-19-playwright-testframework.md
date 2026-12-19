# Playwright Testframework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A ready-to-start Playwright Test framework in TypeScript with typed API clients generated locally from committed OpenAPI specs, UI page objects, environments, tags, Allure and GitHub Actions CI.

**Architecture:** One npm package. Specs in `openapi/` are turned into type-only modules (`src/api/generated/*.d.ts`, git-ignored) by `openapi-typescript`. `openapi-fetch` clients run on a `fetch` adapter backed by Playwright's `APIRequestContext`, so calls show in traces. Clients, page objects and test data are exposed as Playwright fixtures. Suites are Playwright projects (`unit`, `api`, `setup`, `ui-chromium`) plus tags.

**Tech Stack:** Node ≥22, TypeScript (strict), `@playwright/test`, `openapi-typescript`, `openapi-fetch`, `zod`, `dotenv`, `@faker-js/faker`, `allure-playwright` + `allure` (npm CLI), `tsx`, `cross-env`, ESLint (flat config, `typescript-eslint`, `eslint-plugin-playwright`), Prettier.

**Spec:** `docs/superpowers/specs/2026-12-19-playwright-testframework-design.md`

## Global Constraints

- A fresh clone must be green with `npm ci && npx playwright install --with-deps && npm test`, with no secrets, no local services, no Java.
- Node.js 22 LTS or newer (`"engines": { "node": ">=22" }`). Single npm package, no workspaces.
- Specs committed in `openapi/`; the build never downloads specs.
- Generated code lives only in `src/api/generated/`: git-ignored, excluded from ESLint and Prettier, marked `linguist-generated` in `.gitattributes`, every file starts with the banner `// GENERATED — DO NOT EDIT. Regenerate with \`npm run generate\`.`
- Generated modules are imported with `import type` only (enforce `@typescript-eslint/consistent-type-imports`), so tests run even before generation; generation is needed for typecheck/IDE.
- Systems under test: Petstore `https://petstore3.swagger.io/api/v3`; Petstore Analyzer `http://localhost:8080` (local only); UI Sauce Demo `https://www.saucedemo.com`.
- Tags: `@api`, `@ui`, `@petstore`, `@petstore-analyzer`, `@smoke`, `@dev-utils`. `@petstore-analyzer` and `@dev-utils` excluded by default.
- Test-created pets always have a name starting with `mbtf-`. Tests never assert on other users' data (no global counts, no fixed ids) except the local-only analyzer comparison.
- `retries: 2` and `forbidOnly` in CI only; 0 retries locally.
- Use the latest stable version of each library at build time.

## Review Focus

1. **Fresh clone, no generated folder** — `rm -rf src/api/generated && npm ci` must regenerate types, and `npm run typecheck` must pass. (Task 2, step "fresh clone check".)
2. **Responses with no or non-JSON body** (Petstore `DELETE` returns text/empty, 204) — the fetch adapter must not throw "Response with null body status cannot have body". (Task 3 tests.)
3. **Missing/invalid config value** — the error must name the variable and the env file it was expected in, not a zod dump. (Task 1 tests.)
4. **Petstore returns string tags** that violate its spec — tests must not crash on them. (Task 4 `normalizePet` test.)
5. **Analyzer not running** when `npm run test:analyzer` is called — must fail fast with "Petstore Analyzer not reachable at http://localhost:8080 … start it with `mvn clean install spring-boot:run`", not hang until timeout. (Task 5.)

Also note: `--grep @petstore` matches `@petstore-analyzer` titles too; it only stays correct because the default `EXCLUDE_TAGS` removes analyzer tests. Keep that in mind when editing scripts.

---

### Task 1: Project scaffold and config loader

**Files:**

- Create: `package.json`, `tsconfig.json`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `.gitattributes`, `.nvmrc` (`22`), `playwright.config.ts`, `environments/.env.tst`, `environments/.env.acc`, `.env.local.example`, `src/config/env.ts`
- Modify: `.gitignore`
- Test: `tests/unit/config.spec.ts`

**Interfaces:**

- Produces:
  ```ts
  // src/config/env.ts
  export type TestEnv = 'tst' | 'acc';
  export interface Config {
    testEnv: TestEnv;
    isCI: boolean;
    petstore: { baseUrl: string; timeoutMs: number };
    petstoreAnalyzer: { baseUrl: string; timeoutMs: number };
    ui: { baseUrl: string; username: string; password: string; lockedOutUsername: string };
  }
  export function resolveEnv(opts: {
    cwd: string;
    processEnv: NodeJS.ProcessEnv;
  }): Record<string, string | undefined>;
  export function loadConfig(opts?: { cwd?: string; processEnv?: NodeJS.ProcessEnv }): Config;
  export const config: Config; // loadConfig() with defaults
  ```
- Env variables (exact names): `TEST_ENV` (default `tst`), `CI`, `PETSTORE_BASE_URL`, `PETSTORE_TIMEOUT_MS`, `PETSTORE_ANALYZER_BASE_URL`, `PETSTORE_ANALYZER_TIMEOUT_MS`, `UI_BASE_URL`, `UI_USERNAME`, `UI_PASSWORD`, `UI_LOCKED_OUT_USERNAME`.
- `environments/.env.tst` and `.env.acc` values: `PETSTORE_BASE_URL=https://petstore3.swagger.io/api/v3`, `PETSTORE_TIMEOUT_MS=20000`, `PETSTORE_ANALYZER_BASE_URL=http://localhost:8080`, `PETSTORE_ANALYZER_TIMEOUT_MS=5000`, `UI_BASE_URL=https://www.saucedemo.com`, `UI_USERNAME=standard_user`, `UI_PASSWORD=secret_sauce`, `UI_LOCKED_OUT_USERNAME=locked_out_user` (acc identical, with a comment that it is a placeholder for a real acceptance environment).
- Precedence: real env vars > `.env.local` > `environments/.env.<TEST_ENV>` (use `dotenv.parse`, merge objects; don't mutate `process.env`).

- [ ] **Step 1: Scaffold tooling**

`npm init`, install dev deps from the Tech Stack. `package.json`: `"type": "module"`, `"private": true`, `engines`, scripts `typecheck` (`tsc --noEmit`), `lint` (`eslint .`), `format` (`prettier --write .`), `format:check`, `test` (`playwright test`), `test:unit` (`playwright test --project=unit`). `tsconfig.json`: strict, `noEmit`, `module`/`moduleResolution` `NodeNext` or `Bundler` (builder's call, must work with Playwright's loader), include `src`, `tests`, `scripts`, `playwright.config.ts`. `.gitignore` adds: `node_modules/`, `test-results/`, `playwright-report/`, `reports/`, `allure-results/`, `allure-report/`, `.auth/`, `.env.local`, `src/api/generated/`. `.gitattributes`: `src/api/generated/** linguist-generated=true`. ESLint and Prettier ignore `src/api/generated/`. `playwright.config.ts` for now: one project `{ name: 'unit', testDir: 'tests/unit' }`.

- [ ] **Step 2: Write the failing tests** in `tests/unit/config.spec.ts` (each writes env files into a temp dir and calls `loadConfig({ cwd, processEnv })`):
  - `loads tst values by default` → `config.testEnv === 'tst'`, `petstore.baseUrl === 'https://petstore3.swagger.io/api/v3'`, `petstore.timeoutMs === 20000`.
  - `TEST_ENV=acc selects .env.acc` → value from the acc file.
  - `.env.local overrides the environment file` and `process env overrides .env.local`.
  - `isCI is true when CI is set` (`CI: 'true'`) and false otherwise.
  - `missing value names the variable and file` → `expect(() => loadConfig(...)).toThrow(/UI_PASSWORD.*environments\/\.env\.tst/)`.
  - `invalid TEST_ENV is rejected` → `toThrow(/TEST_ENV.*tst \| acc/)`.
  - `non-numeric timeout is rejected` → `toThrow(/PETSTORE_TIMEOUT_MS/)`.

- [ ] **Step 3: Run** `npm run test:unit` — Expected: FAIL (module `src/config/env.ts` not found).

- [ ] **Step 4: Implement `src/config/env.ts`** with zod (`z.coerce.number().int().positive()` for timeouts, `z.string().url()` for URLs); format zod issues into one message per variable naming the env file path.

- [ ] **Step 5: Run** `npm run test:unit && npm run typecheck && npm run lint && npm run format:check` — Expected: all pass.

- [ ] **Step 6: Commit** — `chore: scaffold project and typed config loader`

---

### Task 2: Client generation pipeline

**Files:**

- Create: `openapi/petstore.json`, `openapi/petstore-analyzer.yaml`, `scripts/generate-clients.ts`, `src/api/clients.ts`
- Modify: `package.json` (scripts), `playwright.config.ts` (nothing), `tsconfig.json` if needed
- Test: `tests/unit/generate-clients.spec.ts`, `tests/unit/fixtures/minimal-spec.yaml`

**Interfaces:**

- Consumes: none.
- Produces:
  ```ts
  // scripts/generate-clients.ts
  export const GENERATED_BANNER: string; // exact text from Global Constraints
  export function generateClients(opts: { specDir: string; outDir: string }): Promise<string[]>; // returns written file paths
  // when run directly (node entry check): generateClients({ specDir: 'openapi', outDir: 'src/api/generated' })

  // src/api/clients.ts
  export type FetchFn = (input: Request) => Promise<Response>;
  export type PetstoreClient = Client<PetstorePaths>; // Client from openapi-fetch
  export type PetstoreAnalyzerClient = Client<AnalyzerPaths>;
  export function createPetstoreClient(opts: { baseUrl: string; fetch: FetchFn }): PetstoreClient;
  export function createPetstoreAnalyzerClient(opts: {
    baseUrl: string;
    fetch: FetchFn;
  }): PetstoreAnalyzerClient;
  export type Pet = PetstoreComponents['schemas']['Pet'];
  export type Tag = PetstoreComponents['schemas']['Tag'];
  export type PetStatus = NonNullable<Pet['status']>;
  export type TotalResponse = AnalyzerComponents['schemas']['TotalResponse'];
  ```
- Output file name = spec basename + `.d.ts` (`petstore.d.ts`, `petstore-analyzer.d.ts`).

- [ ] **Step 1: Pin the specs.** Download `https://petstore3.swagger.io/api/v3/openapi.json` → `openapi/petstore.json` and `https://raw.githubusercontent.com/MaikelBruin/mb-demo-applications-petstore-analyzer/main/api/definition/petstore-analyzer-api.yaml` → `openapi/petstore-analyzer.yaml`. Optional `update-specs` script with those two URLs (builder's call).

- [ ] **Step 2: Write the failing tests** in `tests/unit/generate-clients.spec.ts` (temp `specDir` containing `minimal-spec.yaml` with one `GET /ping` path, temp `outDir`):
  - `writes one d.ts per spec` → returns `[<outDir>/minimal-spec.d.ts]`, file exists.
  - `output starts with the generated banner` → `content.startsWith(GENERATED_BANNER)`.
  - `output contains the paths interface` → `content` matches `/export interface paths/` and `/"\/ping"/`.
  - `ignores non-spec files` → a `README.md` in `specDir` produces no output (only `.json`, `.yaml`, `.yml`).

- [ ] **Step 3: Run** `npm run test:unit` — Expected: FAIL (cannot find `scripts/generate-clients.ts`).

- [ ] **Step 4: Implement `generateClients`** with `openapi-typescript`'s Node API (`openapiTS(pathToFileURL(file))` + `astToString`), creating `outDir` if missing.

- [ ] **Step 5: Wire scripts:** `generate` (`tsx scripts/generate-clients.ts`), `postinstall`, `pretypecheck`, `prelint` all run `npm run generate`. Run `npm run generate` — Expected: two files in `src/api/generated/`, both with the banner.

- [ ] **Step 6: Implement `src/api/clients.ts`** with `import type` from `./generated/petstore` and `./generated/petstore-analyzer`, wrapping `createClient<paths>({ baseUrl, fetch })`.

- [ ] **Step 7: Fresh clone check (Review Focus 1):** `rm -rf src/api/generated node_modules && npm ci && npm run typecheck && npm run test:unit` — Expected: all pass, `git status` shows no generated files.

- [ ] **Step 8: Commit** — `feat: generate typed API clients from committed OpenAPI specs`

---

### Task 3: Playwright fetch adapter

**Files:**

- Create: `src/api/playwright-fetch.ts`
- Test: `tests/unit/playwright-fetch.spec.ts`

**Interfaces:**

- Consumes: `FetchFn` from `src/api/clients.ts`.
- Produces: `export function createPlaywrightFetch(request: APIRequestContext, opts?: { timeoutMs?: number }): FetchFn;`
- Behavior: forwards method, URL, headers and body (`await input.arrayBuffer()` → `Buffer`, omitted when empty) to `request.fetch(url, { method, headers, data, timeout, failOnStatusCode: false })`; returns a WHATWG `Response` with status, statusText, headers (`headersArray()`), and body bytes — `null` body for 204/205/304 and for `HEAD`.

- [ ] **Step 1: Write the failing tests.** Start a `node:http` server on port 0 in `test.beforeAll` (close in `afterAll`) with routes: `GET /json` → `{"ok":true}`; `POST /echo` → echoes body and `content-type`; `DELETE /empty` → 204; `GET /text` → `text/plain` `"Pet deleted"`; `GET /missing` → 404 `{"message":"Pet not found"}`. Use the built-in `request` fixture. Tests:
  - `returns JSON bodies` → `await res.json()` equals `{ ok: true }`, `res.status === 200`.
  - `sends method, headers and body` → echoed body equals sent JSON, echoed content-type `application/json`.
  - `handles 204 without a body` → `res.status === 204`, `await res.text() === ''`, no throw.
  - `handles text bodies` → `await res.text() === 'Pet deleted'`.
  - `does not throw on 4xx` → `res.status === 404`, `res.ok === false`.
  - `works with openapi-fetch end to end` → `createClient<any>({ baseUrl, fetch: createPlaywrightFetch(request) }).GET('/json')` gives `data` `{ ok: true }`.

- [ ] **Step 2: Run** `npm run test:unit` — Expected: FAIL (module not found).

- [ ] **Step 3: Implement `createPlaywrightFetch`.**

- [ ] **Step 4: Run** `npm run test:unit` — Expected: PASS.

- [ ] **Step 5: Commit** — `feat: route openapi-fetch clients through Playwright APIRequestContext`

---

### Task 4: Petstore API tests, fixtures and test data

**Files:**

- Create: `src/data/pet-factory.ts`, `src/api/petstore-quirks.ts`, `src/fixtures/api-fixtures.ts`, `src/fixtures/index.ts`, `tests/api/petstore/pet.spec.ts`, `tests/api/petstore/cleanup.spec.ts`
- Modify: `playwright.config.ts`, `package.json` (scripts)
- Test: `tests/unit/pet-factory.spec.ts`, `tests/unit/petstore-quirks.spec.ts`

**Interfaces:**

- Consumes: `config` (Task 1), `createPetstoreClient`, `createPetstoreAnalyzerClient`, `Pet`, `PetStatus` (Task 2), `createPlaywrightFetch` (Task 3).
- Produces:
  ```ts
  // src/data/pet-factory.ts
  export const PET_NAME_PREFIX = 'mbtf-';
  export function buildPet(overrides?: Partial<Pet>): Pet; // id: faker int in [1e9, 9e9], name `${PET_NAME_PREFIX}${faker word}`, photoUrls ≥1, category, status 'available'
  // src/api/petstore-quirks.ts  (comment: known SUT quirk, public Petstore returns string tags violating its spec)
  export function normalizePet(raw: unknown): Pet; // string tags → { name }
  // src/fixtures/api-fixtures.ts
  type ApiFixtures = { petstore: PetstoreClient; petstoreAnalyzer: PetstoreAnalyzerClient; trackPet: (id: number) => void };
  export const test: TestType<ApiFixtures & ...>;
  // src/fixtures/index.ts
  export const test = mergeTests(apiTest /*, uiTest added in Task 6 */); export { expect } from '@playwright/test';
  ```
- `trackPet` teardown deletes every tracked id via `DELETE /pet/{petId}`, ignoring 404.
- Playwright config: add project `{ name: 'api', testDir: 'tests/api' }`; top-level `grepInvert` built from env `EXCLUDE_TAGS` (default `@petstore-analyzer|@dev-utils`; empty string → no `grepInvert`).
- Scripts: `test:api` (`playwright test --project=api`), `test:petstore` (`playwright test --grep @petstore`), `test:smoke` (`playwright test --grep @smoke`), `test:dev-utils` (`cross-env EXCLUDE_TAGS= playwright test --grep @dev-utils`), `test:tags` (`playwright test --grep`).

- [ ] **Step 1: Write failing unit tests:**
  - `pet-factory.spec.ts`: `names start with mbtf-`; `ids are unique across 100 pets` (`new Set(ids).size === 100`); `overrides win` (`buildPet({ status: 'sold' }).status === 'sold'`).
  - `petstore-quirks.spec.ts`: `converts string tags to Tag objects` (`normalizePet({ id: 1, name: 'x', photoUrls: [], tags: ['dog'] }).tags` equals `[{ name: 'dog' }]`); `keeps object tags unchanged`.

- [ ] **Step 2: Run** `npm run test:unit` — Expected: FAIL; then implement `pet-factory.ts` and `petstore-quirks.ts`; run again — Expected: PASS.

- [ ] **Step 3: Implement fixtures** (`api-fixtures.ts`, `index.ts`) and the config changes above.

- [ ] **Step 4: Write API tests** in `tests/api/petstore/pet.spec.ts`, `test.describe('pet', { tag: ['@api', '@petstore'] })`, all using `buildPet` + `trackPet`:
  - `creates, reads, updates and deletes a pet` (`tag: '@smoke'`): POST → 200 and `data.name === pet.name`; GET → same id; PUT with `status: 'sold'` → `data.status === 'sold'`; DELETE → 200; GET → 404.
  - `finds a created pet by status`: create with `status: 'pending'`; `findByStatus` result (through `normalizePet`) contains our id.
  - `finds a created pet by tag`: create with tag `mbtf-<uuid>`; `findByTags` with that tag contains our id.
  - `returns 404 for an unknown pet id`: GET a fresh `buildPet().id` never created → `response.status === 404`.

- [ ] **Step 5: Write** `tests/api/petstore/cleanup.spec.ts` (`tag: ['@api', '@petstore', '@dev-utils']`): `deletes pets created by this framework` — collects pets with status `available|pending|sold`, filters `name?.startsWith(PET_NAME_PREFIX)`, deletes each, then asserts none remain.

- [ ] **Step 6: Run** `npm run test:api` — Expected: 4 pet tests pass, cleanup not run. Run `npm run test:dev-utils` — Expected: cleanup passes. Run `npm run typecheck && npm run lint` — Expected: pass.

- [ ] **Step 7: Commit** — `feat: Petstore API tests with typed clients, fixtures and test data`

---

### Task 5: Petstore Analyzer tests (local only)

**Files:**

- Create: `tests/api/petstore-analyzer/analyzer.spec.ts`
- Modify: `package.json` (script `test:analyzer`: `cross-env EXCLUDE_TAGS= playwright test --grep @petstore-analyzer`)

**Interfaces:**

- Consumes: `petstore`, `petstoreAnalyzer`, `trackPet` fixtures, `buildPet`, `normalizePet` (Task 4); analyzer endpoints `GET /api/totals?tag=`, `GET /api/totals/available`, `GET /api/available/rats`.

- [ ] **Step 1: Reachability guard (Review Focus 5):** `test.beforeAll` probes `GET /api/totals/available` with `config.petstoreAnalyzer.timeoutMs` (5000); on network error or timeout throw `Petstore Analyzer not reachable at ${baseUrl}. Start it from mb-demo-applications-petstore-analyzer with \`mvn clean install spring-boot:run\`.`

- [ ] **Step 2: Write the tests**, `test.describe('petstore analyzer', { tag: ['@api', '@petstore-analyzer'] })`:
  - for `tag` of `['dog', 'cat']`: `total for tag "${tag}" matches the Petstore` — `expect.poll` over a function fetching both the Petstore `findByTags` length and the analyzer total in one go, expecting the pair to be equal (tolerates concurrent changes on the public Petstore).
  - `available total matches the Petstore` — same pattern with `findByStatus('available')` vs `/api/totals/available`.
  - `reports available rats after a rat is added` — create an available rat (check the analyzer source for whether "rat" is the tag or the category name and build the pet to match), `trackPet`, then `/api/available/rats` → `hasAvailable === true`.

- [ ] **Step 3: Verify exclusion and guard** without the analyzer running: `npm test` runs no analyzer test; `npm run test:analyzer` fails within ~5 s with the guard message. If the analyzer can be started locally, run `npm run test:analyzer` against it — Expected: PASS. Report which of these was verified.

- [ ] **Step 4: Commit** — `feat: Petstore Analyzer API tests (local only)`

---

### Task 6: UI tests with page objects

**Files:**

- Create: `src/pages/login-page.ts`, `src/pages/inventory-page.ts`, `src/pages/cart-page.ts`, `src/pages/checkout-page.ts`, `src/fixtures/ui-fixtures.ts`, `src/data/customer-factory.ts`, `tests/ui/auth.setup.ts`, `tests/ui/login.spec.ts`, `tests/ui/checkout.spec.ts`
- Modify: `src/fixtures/index.ts` (merge `uiTest`), `playwright.config.ts`, `package.json` (`test:ui`: `playwright test --project=ui-chromium`)
- Test: `tests/unit/customer-factory.spec.ts`

**Interfaces:**

- Produces:
  ```ts
  class LoginPage {
    constructor(page: Page);
    goto(): Promise<void>;
    login(username: string, password: string): Promise<void>;
    readonly error: Locator;
  }
  class InventoryPage {
    constructor(page: Page);
    goto(): Promise<void>;
    addToCart(productName: string): Promise<void>;
    openCart(): Promise<void>;
    readonly cartBadge: Locator;
  }
  class CartPage {
    constructor(page: Page);
    checkout(): Promise<void>;
    readonly items: Locator;
  }
  class CheckoutPage {
    constructor(page: Page);
    fillInformation(c: Customer): Promise<void>;
    finish(): Promise<void>;
    readonly completeHeader: Locator;
  }
  type Customer = { firstName: string; lastName: string; postalCode: string };
  export function buildCustomer(overrides?: Partial<Customer>): Customer;
  type UiFixtures = {
    loginPage: LoginPage;
    inventoryPage: InventoryPage;
    cartPage: CartPage;
    checkoutPage: CheckoutPage;
  };
  ```
- Sauce Demo `data-test` ids: `username`, `password`, `login-button`, `error`, `shopping-cart-badge`, `shopping-cart-link`, `checkout`, `firstName`, `lastName`, `postalCode`, `continue`, `finish`, `complete-header`, `inventory-item`, `inventory-item-name`. Inventory path `/inventory.html`.
- Config: `use.testIdAttribute: 'data-test'`, `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`, `trace: 'retain-on-failure'`. Projects: `{ name: 'setup', testDir: 'tests/ui', testMatch: /.*\.setup\.ts/ }`, `{ name: 'ui-chromium', testDir: 'tests/ui', testIgnore: /.*\.setup\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], baseURL: config.ui.baseUrl, storageState: '.auth/standard-user.json' } }`. Other browsers: not added (README says how).
- `addToCart` locates the `inventory-item` filtered by name and clicks its button by role `Add to cart`.

- [ ] **Step 1: Unit test** `customer-factory.spec.ts`: `builds a complete customer` (all three fields non-empty), `overrides win`. Run — FAIL; implement; run — PASS.

- [ ] **Step 2: Implement page objects, `ui-fixtures.ts`, the merge in `index.ts`, and config changes.**

- [ ] **Step 3: Write** `tests/ui/auth.setup.ts`: log in as `config.ui.username`, assert URL `/inventory.html`, save `storageState` to `.auth/standard-user.json`.

- [ ] **Step 4: Write UI tests**, `tag: '@ui'`:
  - `login.spec.ts` with `test.use({ storageState: { cookies: [], origins: [] } })`: `logs in with valid credentials` (`@smoke`) → URL `/inventory.html`; `shows an error for a locked out user` → `error` contains `Sorry, this user has been locked out.`
  - `checkout.spec.ts` (uses stored state, starts with `inventoryPage.goto()`): `adds a product to the cart` → `cartBadge` has text `1`; `completes checkout` (`@smoke`) → add `Sauce Labs Backpack`, cart, checkout, `buildCustomer()`, finish → `completeHeader` has text `Thank you for your order!`.

- [ ] **Step 5: Run** `npm run test:ui` — Expected: setup + 4 tests pass. Run `npm test` — Expected: unit, api and ui all green, analyzer and dev-utils not run. `npm run typecheck && npm run lint` pass.

- [ ] **Step 6: Commit** — `feat: UI tests with page objects and stored login state`

---

### Task 7: Reporting and CI

**Files:**

- Create: `.github/workflows/tests.yml`
- Modify: `playwright.config.ts`, `package.json`

**Interfaces:**

- Reporters: `[['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'reports/junit.xml' }], ['allure-playwright', { resultsDir: 'allure-results' }]]`; `retries: process.env.CI ? 2 : 0`; `forbidOnly: !!process.env.CI`.
- Scripts: `report` (`playwright show-report`), `report:allure` (generate `allure-results` → `allure-report` and open it with the npm `allure` CLI; check the CLI's current commands).

- [ ] **Step 1: Configure reporters and scripts.** Run `npm run test:unit && npm run report:allure` — Expected: Allure report builds from `allure-results` and opens (or prints its URL).

- [ ] **Step 2: Write `.github/workflows/tests.yml`:** name `Tests`; triggers `push` (`main`, `feat/**`), `pull_request`, `workflow_dispatch` with optional input `tags`; permissions `contents: read`, `checks: write`. Every job: `actions/checkout`, `actions/setup-node` (node 22, `cache: npm`), `npm ci`. Jobs:
  - `lint`: `npm run typecheck`, `npm run lint`, `npm run format:check`.
  - `unit`: `npm run test:unit`.
  - `api`: `npm run test:api`.
  - `ui`: `npx playwright install --with-deps chromium`, `npm run test:ui`.
  - `custom` (only `if: inputs.tags != ''` on dispatch): install chromium, `npx playwright test --grep "$TAGS"` with `TAGS: ${{ inputs.tags }}` passed via `env` (no direct interpolation into the shell).
  - Test jobs, `if: always()`: upload `playwright-report/` and `allure-results/` as artifacts named per job, and publish `reports/junit.xml` with `dorny/test-reporter` (`reporter: java-junit`, name per job).

- [ ] **Step 3: Validate the workflow locally** with `npx --yes action-validator .github/workflows/tests.yml` (or `actionlint` if available) — Expected: no errors. Real run happens after push (user's call).

- [ ] **Step 4: Commit** — `ci: GitHub Actions pipeline with HTML, JUnit and Allure reports`

---

### Task 8: Documentation

**Files:**

- Create: `CLAUDE.md`
- Modify: `README.md`

- [ ] **Step 1: Write `README.md`:** what it is (TS counterpart of mb-testframeworks-java, link), quick start (the Global Constraints command), project layout, adding an API client (spec into `openapi/` → `npm run generate` → `create…Client` in `clients.ts` → fixture line → base URL in env files), tags and npm scripts table, `EXCLUDE_TAGS`, environments and `.env.local`, running the analyzer locally, reports (HTML, Allure), CI jobs, adding Firefox/WebKit projects.

- [ ] **Step 2: Write `CLAUDE.md`:** conventions — never edit or commit `src/api/generated/`; `import type` from generated modules; test pets via `buildPet` + `trackPet`; no assertions on other users' Petstore data; locators via `getByRole`/`getByTestId`; tag every test.

- [ ] **Step 3: Final verification:** `rm -rf node_modules src/api/generated && npm ci && npx playwright install --with-deps chromium && npm test && npm run typecheck && npm run lint && npm run format:check` — Expected: all green.

- [ ] **Step 4: Commit** — `docs: README and CLAUDE.md`
