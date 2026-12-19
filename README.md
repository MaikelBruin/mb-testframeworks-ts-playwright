# mb-testframeworks-ts-playwright

A ready-to-start test automation framework for **API and UI testing** with
[Playwright Test](https://playwright.dev) and TypeScript. It's the TypeScript
counterpart of [mb-testframeworks-java](https://github.com/MaikelBruin/mb-testframeworks-java),
built the usual Playwright way: fixtures, projects and tags.

Highlights:

- **Typed API clients generated from OpenAPI specs.** You don't write API
  clients by hand. Drop a spec into `openapi/` and you get a fully typed client.
  A spec change that breaks a test is a compile error.
- **API calls go through Playwright**, so every request shows up in the trace
  viewer and the HTML report.
- **Page objects as fixtures**, with a login that runs once and is reused.
- **Environments** (`tst`, `acc`) with a git-ignored `.env.local` for secrets.
- **Reports**: Playwright HTML, JUnit and [Allure](https://allurereport.org).
- **CI** on GitHub Actions.

## Quick start

Requires Node.js 22.13 or newer.

```bash
npm ci                                   # also generates the API clients
npx playwright install --with-deps chromium
npm test
```

No secrets, local services or Java needed.

## Systems under test

| System                                                                                     | Used for                | Where                               |
| ------------------------------------------------------------------------------------------ | ----------------------- | ----------------------------------- |
| [Swagger Petstore v3](https://petstore3.swagger.io)                                        | API tests               | public                              |
| [Petstore Analyzer](https://github.com/MaikelBruin/mb-demo-applications-petstore-analyzer) | API tests (integration) | local only, `http://localhost:8080` |
| [Sauce Demo](https://www.saucedemo.com)                                                    | UI tests                | public practice shop                |

The public Petstore is shared with everyone. Tests only check data they created
themselves. Created pets have names starting with `mbtf-`, and the tests delete
them afterwards.

## Project layout

```
openapi/                  OpenAPI specs (committed, source of truth for the clients)
scripts/generate-clients.ts   generates src/api/generated/ from openapi/
src/
  api/
    generated/            GENERATED, git-ignored: types per spec
    clients.ts            create...Client() functions and type aliases
    playwright-fetch.ts   runs the clients on Playwright's APIRequestContext
    petstore-quirks.ts    workarounds for known Petstore quirks
  config/                 typed, validated configuration
  data/                   test data factories (faker)
  fixtures/               Playwright fixtures: API clients, page objects
  pages/                  page objects
tests/
  api/                    API tests
  ui/                     UI tests (+ auth.setup.ts)
  unit/                   unit tests for the framework itself
environments/             .env.tst, .env.acc (non-secret values)
```

## Writing tests

Import `test` and `expect` from `src/fixtures` to get the clients and pages:

```ts
import { buildPet } from '../../../src/data/pet-factory';
import { test, expect } from '../../../src/fixtures';

test('finds a pet', { tag: ['@api', '@petstore'] }, async ({ petstore, trackPet }) => {
  const pet = buildPet();
  trackPet(pet.id); // deleted after the test, pass or fail
  await petstore.POST('/pet', { body: pet });

  const { data, response } = await petstore.GET('/pet/{petId}', {
    params: { path: { petId: pet.id } }, // paths, params and bodies are all typed
  });
  expect(response.status).toBe(200);
  expect(data?.name).toBe(pet.name);
});
```

## Adding an API client

1. Put the spec in `openapi/`, for example `openapi/orders.yaml`.
2. Run `npm run generate`. This writes `src/api/generated/orders.d.ts`.
3. Add a `createOrdersClient()` function in `src/api/clients.ts`, modelled on
   `createPetstoreClient()`.
4. Add an `orders` fixture in `src/fixtures/api-fixtures.ts`.
5. Add `ORDERS_BASE_URL` to `environments/.env.*` and to `src/config/env.ts`.

The generated code is never committed or edited. It's rebuilt on `npm ci`,
`npm run typecheck` and `npm run lint`. To update a spec, replace the file in
`openapi/` and commit it. The typecheck then shows every test the change breaks.

## Running tests

| Script                               | Runs                                                    |
| ------------------------------------ | ------------------------------------------------------- |
| `npm test`                           | everything except `@petstore-analyzer` and `@dev-utils` |
| `npm run test:unit`                  | framework unit tests                                    |
| `npm run test:api`                   | API tests                                               |
| `npm run test:ui`                    | UI tests in Chromium                                    |
| `npm run test:petstore`              | `@petstore` tests                                       |
| `npm run test:smoke`                 | `@smoke` tests                                          |
| `npm run test:analyzer`              | `@petstore-analyzer` tests (needs the analyzer)         |
| `npm run test:dev-utils`             | maintenance: deletes leftover `mbtf-` pets              |
| `npm run test:tags -- "@ui\|@smoke"` | any tag expression                                      |

Tags: `@api`, `@ui`, `@petstore`, `@petstore-analyzer`, `@smoke`, `@dev-utils`, `@unit`.
`EXCLUDE_TAGS` controls what is skipped by default (`@petstore-analyzer|@dev-utils`).
Set it to an empty value to skip nothing.

### Petstore Analyzer tests

Start the analyzer from
[mb-demo-applications-petstore-analyzer](https://github.com/MaikelBruin/mb-demo-applications-petstore-analyzer)
with `mvn clean install spring-boot:run`, then run `npm run test:analyzer`. If
it isn't running, the tests stop at once with a message saying so.

### Other browsers

UI tests run in Chromium. To add Firefox or WebKit, copy the `ui-chromium`
project in `playwright.config.ts` with `devices['Desktop Firefox']` or
`devices['Desktop Safari']`, then install that browser with `npx playwright install`.

## Configuration

`TEST_ENV` picks the environment (`tst` by default, or `acc`). Values are read in
this order, highest priority first:

1. real environment variables
2. `.env.local` (git-ignored; copy `.env.local.example`)
3. `environments/.env.<TEST_ENV>`

Missing or invalid values stop the run with a message naming the variable and
the file it belongs in.

## Reports

- `npm run report` opens the Playwright HTML report, including traces of failed tests.
- `npm run report:allure` builds and opens the Allure report from `allure-results/`.
- JUnit XML is written to `reports/junit.xml`.

## CI

`.github/workflows/tests.yml` runs on pushes to `main` and `feat/**`, on pull
requests, and manually.

- **lint**: typecheck, ESLint and Prettier.
- **unit**, **api** and **ui** test jobs: each uploads its HTML report and Allure
  results as artifacts, and publishes JUnit results as a check.
- **custom**: a manual run with a `tags` input runs just those tags.

In CI, tests are retried twice, because the public Petstore is occasionally
flaky. Locally there are no retries, so flaky tests stay visible.

## License

GPL-3.0, see [LICENSE](LICENSE).
