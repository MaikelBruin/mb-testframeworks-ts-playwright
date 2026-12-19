# Project conventions

Playwright Test + TypeScript framework. See README.md for layout and scripts.

- `src/api/generated/` is build output from `openapi/` (`npm run generate`). Never edit or commit it.
  Import from it with `import type` only.
- To change an API, change its spec in `openapi/`, then run `npm run typecheck`.
- Tests import `test` and `expect` from `src/fixtures`, not from `@playwright/test`. Unit tests are the exception.
- Create Petstore pets with `buildPet()` and register them with `trackPet()` so they get cleaned up.
- Never assert on other users' data in the public Petstore. No global counts, no fixed ids.
- Petstore `DELETE` returns plain text: pass `parseAs: 'text'`.
- Locators: `getByRole` / `getByTestId` (`data-test` attribute). Page objects live in `src/pages/` and are fixtures.
- Tag every test: `@api` or `@ui` or `@unit`, plus the system (`@petstore`, `@petstore-analyzer`) and `@smoke` where it fits.
- Before committing, run `npm run typecheck && npm run lint && npm run format:check && npm test`.
