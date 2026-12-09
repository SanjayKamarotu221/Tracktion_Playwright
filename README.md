# Tracktion QA - Playwright + TypeScript Framework

End-to-end UI automation for the Tracktion QA application, built on Playwright with the Page Object Model (POM), custom fixtures, Allure reporting and a GitHub Actions CI pipeline.

## Folder structure
```
pages/                 -> One class per page/popup (locators + actions)
  BasePage.ts            common helpers, every page extends this
  LoginPage.ts
  DashboardPage.ts
  NewActionItemPopup.ts
fixtures/
  test-fixtures.ts     -> Injects page objects into tests (loginPage, dashboardPage, newactionitem)
tests/                 -> Test steps only (*.spec.ts)
  login.spec.ts
  actionitemcreationIndividual.spec.ts
  actionitemcreationGropu.spec.ts
test-data/
  users.ts             -> Credentials read from .env (fails fast if missing)
utils/
  actionScreenshots.ts -> Auto-screenshot after each page/locator action, attached to the report
reporters/
  MyReporter.ts        -> Optional custom HTML reporter with embedded screenshots
.github/workflows/
  playwright-qa.yml    -> CI pipeline
playwright.config.ts   -> Browsers, timeouts, reporters, 1920x1080 viewport
.env.example           -> Template for .env
```

## Setup
```
npm install
npx playwright install
cp .env.example .env     # then fill in your values
```

`.env` variables:

| Variable             | Description                                         |
|----------------------|-----------------------------------------------------|
| `BASE_URL`           | Application URL (QA login page)                     |
| `USER_EMAIL`         | Login email                                         |
| `USER_PASSWORD`      | Login password                                      |
| `ACTION_SCREENSHOTS` | Optional. Set to `off` to disable per-action screenshots |

> Never commit `.env`.

## Run
```
npm test                 # all tests, all browsers (chromium, firefox, webkit)
npm run test:chrome      # chromium only
npm run test:headed      # chromium, headed
npm run test:ui          # Playwright UI mode
npm run codegen          # record locators
```

Run a single spec:
```
npx playwright test tests/login.spec.ts --project=chromium
```

## Reports
```
npm run report           # open Playwright HTML report (playwright-report/)
npm run allure:generate  # build Allure report from allure-results/
npm run allure:open      # open the generated Allure report
npm run allure:serve     # generate + open in one step
```

On failure, Playwright keeps a screenshot and video; a trace is recorded on the first retry.

## CI (GitHub Actions)
`.github/workflows/playwright-qa.yml` runs on every push and pull request to `main`:
1. Installs dependencies (`npm ci`) and Playwright browsers
2. Runs `npm run test:chrome` with `CI=true` (2 retries, 1 worker)
3. Uploads `playwright-report/`, `allure-results/` and `test-results/` as an artifact (kept 15 days)

Required repository secrets: `BASE_URL`, `USER_EMAIL`, `USER_PASSWORD`.

## Adding a new page
1. Create `pages/XyzPage.ts` (extends `BasePage`) with its locators and actions.
2. Register it in `fixtures/test-fixtures.ts`:
   ```ts
   xyzPage: async ({ page }, use) => { await use(new XyzPage(page)); },
   ```
3. Import `test`/`expect` from `../fixtures/test-fixtures` and use it in a spec:
   ```ts
   test('my test', async ({ xyzPage }) => { ... });
   ```
