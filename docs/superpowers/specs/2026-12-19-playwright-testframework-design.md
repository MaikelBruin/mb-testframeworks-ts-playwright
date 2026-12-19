# mb-testframeworks-ts-playwright — design

Date: 2026-12-19
Status: approved

> **Amendment (2026-12-19):** the Petstore Analyzer was removed afterwards at the
> user's request. It was a demo dependency and has no place in a ready-to-use
> framework. Its spec, client, fixture, tests, settings, `@petstore-analyzer`
> tag and `test:analyzer` script are gone. Petstore (API) and Sauce Demo (UI)
> remain the sample systems. Analyzer mentions below are historical.

## Intent and why

A ready-to-start TypeScript test automation framework on Playwright Test, the
TypeScript counterpart of
[mb-testframeworks-java](https://github.com/MaikelBruin/mb-testframeworks-java).
It has two purposes:

1. **Showcase**: a public repo that shows clean, idiomatic Playwright work for
   both API and UI testing.
2. **Starting point**: a base to fork quickly for a take-home assignment in a
   test automation engineer job application. A reviewer must be able to clone
   and run it with no special setup.

It follows **the usual Playwright way** (Playwright Test, fixtures, tags,
projects), not a port of the Java Cucumber/Spring structure.

## Goals

- **API testing through generated, typed clients.** Given an OpenAPI spec,
  generate a typed client and plug it into the framework without
  hand-writing an API client. A spec change that breaks a test shows up as a
  TypeScript compile error, as it does in the Java version.
- **Specs live in the repo; client code is generated locally as part of the
  build.** OpenAPI specs are committed under `openapi/`. The generated code is
  never committed or published: it is git-ignored, clearly marked as generated,
  and produced automatically on `npm ci` / before tests and typecheck. Adding
  an API = drop in a spec, register it, add a fixture line.
- **UI testing** with page objects exposed as fixtures.
- **Environments** (`tst`, `acc`) plus a git-ignored local secrets file.
- **Tag-based selection** of suites (equivalent of the Java Maven profiles).
- **Reporting**: Playwright HTML report and traces, plus Allure (the Java repo
  uses Allure).
- **CI** on GitHub Actions.
- **Quality gates**: strict TypeScript, ESLint, Prettier, typecheck in CI.
- **Unit tests** for the framework's own code (as the Java `DeserializationTests`).

## Non-goals

- Cucumber/BDD (explicitly dropped in favor of the Playwright way).
- Running the Petstore Analyzer in CI or providing Docker for it.
- Publishing client packages to any registry (GitHub Packages would need a
  token even to install, which breaks a fresh clone).
- npm workspaces / a monorepo: with nothing published, a plain folder is
  simpler.
- Visual regression, mobile, performance testing.

## Anti-goals (failure even if it technically works)

- A fresh clone does not run with `npm ci && npx playwright install --with-deps && npm test`.
- The default suite needs secrets, local services or Java.
- Heavy custom abstraction layers on top of Playwright that hide its idioms
  (a reviewer should recognise standard Playwright patterns everywhere).
- Generated code that a reviewer has to know about or generate by hand: it
  must appear automatically after `npm ci`.
- Generated code that gets committed, linted, formatted or hand-edited.

## Constraints

- Node.js 22 LTS or newer (developer machine has 22.5.1). Single npm package,
  no workspaces.
- Only Node is needed. No Java (rules out `openapi-generator`).
- Systems under test:
  - Swagger Petstore v3, public: `https://petstore3.swagger.io/api/v3`.
    Spec: <https://petstore3.swagger.io/api/v3/openapi.json> (or the copy in
    `mb-pipelines-openapi-generator/supporting-files/oas-input/petstore-api.yaml`).
    The public Petstore is shared and flaky in data (other people create and
    delete pets) and sometimes returns tags that violate its own spec (plain
    strings instead of `Tag` objects).
  - Petstore Analyzer v1, local only: `http://localhost:8080`, run from
    [mb-demo-applications-petstore-analyzer](https://github.com/MaikelBruin/mb-demo-applications-petstore-analyzer)
    with `mvn clean install spring-boot:run`. Spec:
    `https://raw.githubusercontent.com/MaikelBruin/mb-demo-applications-petstore-analyzer/main/api/definition/petstore-analyzer-api.yaml`.
    All endpoints are `GET` under `/api/...` (e.g. `/api/totals?tag=`, `/api/totals/dogs`).

## Approaches considered (for the API clients)

|                | Approach                                                                                                   | Trade-off                                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **A (picked)** | `openapi-typescript` (types only) + `openapi-fetch` runtime, connected to Playwright's `APIRequestContext` | Light, type-safe, Node only, mainstream in TS. Calls are path-based (`api.GET('/pet/{petId}', …)`) rather than methods. |
| B              | `openapi-generator` `typescript-fetch` class clients                                                       | Closest to Java (`petApi.findPetsByTags()`), but bulky generated code and needs Java.                                   |
| C              | Generate in-repo, no packages                                                                              | Simplest.                                                                                                               |

The user picked **A**, then decided against npm packages: specs in the repo,
code generated locally at build time (so effectively A's tooling with C's
packaging).

## Design

### Repository layout

```
.github/workflows/tests.yml
openapi/
  petstore.json                 # committed, pinned copy of each spec
  petstore-analyzer.yaml
scripts/
  generate-clients.ts           # generates types for every spec in openapi/
src/
  config/env.ts                 # loads + validates config (zod)
  api/
    generated/                  # GIT-IGNORED, output of generate-clients
      petstore.d.ts
      petstore-analyzer.d.ts
    clients.ts                  # createPetstoreClient(), createAnalyzerClient(), type aliases
    playwright-fetch.ts         # fetch adapter over APIRequestContext
  fixtures/                     # test = base.extend({...}); merged fixtures
  pages/                        # page objects for the UI demo app
  data/                         # test data factories (@faker-js/faker)
tests/
  api/petstore/*.spec.ts
  api/petstore-analyzer/*.spec.ts
  ui/*.spec.ts
  unit/*.spec.ts
environments/
  .env.tst, .env.acc            # committed, non-secret
.env.local.example              # template for the git-ignored .env.local
playwright.config.ts
```

### Generated clients

- Specs are committed in `openapi/` (pinned copies, so builds are
  reproducible and offline; updating a spec is a deliberate commit).
  `npm run update-specs` may re-download them from their source URLs
  (builder's call), but the build never fetches specs.
- `npm run generate` runs `scripts/generate-clients.ts`, which runs
  `openapi-typescript` for every file in `openapi/` and writes
  `src/api/generated/<name>.d.ts`. Each file starts with a
  "GENERATED — DO NOT EDIT, regenerate with `npm run generate`" banner.
- It runs automatically: `postinstall` (so the IDE has types right after
  `npm ci`), and as `pretest` / `pretypecheck` / `prelint` (so a changed spec is always
  picked up). Generation is fast and deterministic.
- `src/api/generated/` is git-ignored and excluded from ESLint and Prettier.
  It is marked in `.gitattributes` with `linguist-generated` too, in case it
  is ever committed by mistake.
- `src/api/clients.ts` (hand-written, small) exports
  `createPetstoreClient({ baseUrl, fetch })` etc., each wrapping
  `openapi-fetch`'s `createClient<paths>()`, plus type aliases
  (e.g. `type Pet = components['schemas']['Pet']`).
- Adding an API: put the spec in `openapi/`, run `npm run generate`, add a
  `create…Client` line in `clients.ts`, a fixture line and a base URL in
  config. The README documents these steps.
- A spec change that breaks a test fails `npm run typecheck` (and CI).
- The Petstore spec-violating tags: handled in the tests or via a small
  response normalisation in the fixture, not by editing generated types.
  Builder's call how, but keep it visible and commented as a known SUT quirk.

### Playwright integration of the clients

- `src/api/playwright-fetch.ts` implements a `fetch` function on top of a
  Playwright `APIRequestContext`, so every API call appears in Playwright's
  trace viewer and HTML report and respects Playwright timeouts.
- Fixtures expose ready clients: `test('…', async ({ petstore, petstoreAnalyzer }) => …)`.
  Base URLs come from config. Clients are test-scoped (fresh per test, like the
  Java `@ScenarioScope`).
- An `expect` helper or custom matcher for "response OK and data present" is
  welcome if it stays small (e.g. `expect(res).toBeOk()`); otherwise plain
  `expect`.

### UI testing

- Demo app: **Sauce Demo** (`https://www.saucedemo.com`), a public practice shop
  with login, product list, cart and checkout. Proposed by Claude because the
  Petstore has no real UI; easy to replace.
- Page objects in `src/pages/`, injected as fixtures (`loginPage`,
  `inventoryPage`, …). Locators via `getByRole`/`getByTestId` (Sauce Demo sets
  `data-test`; configure `testIdAttribute: 'data-test'`).
- Authenticated state via a `setup` project that logs in once and saves
  `storageState`, the standard Playwright pattern.
- Screenshots on failure, video and trace retained on failure (Playwright
  config, replaces the Java screenshot hook).

### Configuration and environments

- `TEST_ENV` (default `tst`) selects `environments/.env.<TEST_ENV>`; then
  `.env.local` (git-ignored) overrides for secrets; then real env vars win.
- `src/config/env.ts` validates with zod and exports a typed `config` object
  (base URLs, timeouts, UI credentials, `isCI`). Missing values fail fast with a
  clear message.
- Sauce Demo credentials are public demo values and may sit in `.env.tst`; the
  `.env.local` mechanism is still shown for real secrets.

### Tags and suites

- Playwright tags on tests/describes: `@api`, `@ui`, `@petstore`,
  `@petstore-analyzer`, `@smoke`, `@dev-utils`.
- Playwright projects: `unit`, `api`, `setup`, `ui-chromium` (Firefox/WebKit
  projects defined but not run by default, builder's call).
- `@petstore-analyzer` and `@dev-utils` are excluded by default via
  `grepInvert`; dedicated scripts include them.
- npm scripts (mirroring the Java Maven profiles): `test`, `test:unit`,
  `test:api`, `test:ui`, `test:petstore`, `test:analyzer`, `test:smoke`, `test:dev-utils`, and
  `test:tags -- --grep "<expr>"`.

### Test content (initial scenarios)

- Petstore API: find pets by status/tag, create → get → update → delete a pet
  using faker data (unique names/ids, cleaned up afterwards), a negative case
  (404 for unknown id).
- Analyzer (local only), ported from the Java feature _(Claude's call)_:
  - count of pets tagged `dog`/`cat` from Petstore equals the analyzer's total
    (parameterised over tags);
  - available-pets count matches;
  - `hasAvailableRats` is true after the test creates its own rat (cleaned up
    afterwards).
  - Not ported: "`hasAvailableRats` is false", because it has to delete
    other people's rats from the shared public Petstore.
- UI: login (valid + locked-out user), add to cart, checkout happy path.
- Unit: the fetch adapter, config loading/validation, data factories.
- `@dev-utils` _(Claude's call)_: a single "clean up pets created by this
  framework" test. It deletes only pets whose name carries the framework's
  prefix (e.g. `mbtf-`), which the data factories always add. The Java
  "delete all pets" scenario is not ported, because it wipes other users'
  data on the public Petstore. Script: `test:dev-utils`.

### Robustness against shared data _(Claude's call)_

`npm test` on a fresh clone must be green, not just run. Assertions never
depend on what other users have in the public Petstore: tests check their own
created data (e.g. "the pet I created is in find-by-status") rather than
counts or fixed ids. Retries stay CI-only (`retries: 2`), so local flakiness
remains visible instead of being hidden.

### Reporting

- Reporters: `list` locally, plus `html` (never auto-open in CI), `junit`
  (for CI check runs), and `allure-playwright`.
- `npm run report` opens the HTML report; `npm run report:allure` builds and
  opens Allure via the npm `allure` CLI (no Java needed).

### CI (`.github/workflows/tests.yml`)

- Triggers: push to `main` and `feat/**`, pull requests, `workflow_dispatch`
  (with an optional tag-expression input).
- Jobs: `lint` (eslint, prettier check, tsc), `unit`, `api` (Petstore only),
  `ui` (Chromium). Node 22, npm cache, Playwright browsers installed with deps.
- Uploads the HTML report and Allure results as artifacts; publishes JUnit
  results as a check run (`dorny/test-reporter`).
- `retries: 2` in CI only (public Petstore is flaky), `forbidOnly` in CI.

### Docs

- `README.md`: what it is, quick start, project layout, how to add an API
  client from a spec, tags and scripts, environments, reports, CI, and how to
  regenerate clients.
- `CLAUDE.md` with short project conventions.

## Left to the builder

- Exact library versions (latest stable at build time).
- Folder names inside `src/` beyond the layout above, helper names.
- Whether a custom `toBeOk` matcher is worth it.
- How exactly to absorb the Petstore tag quirk.
- Extra browsers as opt-in projects.
- Lint rule set details (`typescript-eslint` recommended + `eslint-plugin-playwright`).
