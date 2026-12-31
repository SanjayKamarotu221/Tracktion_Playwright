# Tracktion QA Automation

End-to-end UI test suite for the Tracktion QA app (https://tracktion-qa.nforceone.ai), covering action items, projects, dashboard filters, Bulk Update and the Leadership dashboard across every role.

- **Framework:** Playwright + TypeScript, Page Object Model
- **Reports:** Playwright HTML + Allure, with screenshots at every check
- **CI:** GitHub Actions on every push and pull request to `main`

## Quick start

### 1. Install

```bash
npm install
npx playwright install    # downloads Chrome, Firefox and Safari engines
```

### 2. Configure logins

```bash
cp .env.example .env      # then fill in the values (see Accounts below)
```

### 3. Run

```bash
npm run test:chrome       # all tests in Chrome, same as CI
npm run report            # open the HTML report
```

## Accounts

Each role logs in with its own account, read from `.env` locally and from repository secrets in CI.

| Role        | Variables                                    | Required | If missing                |
|-------------|----------------------------------------------|----------|---------------------------|
| —           | `BASE_URL`                                   | Yes      | Nothing runs              |
| Super Admin | `USER_EMAIL` / `USER_PASSWORD`               | Yes      | Tests fail                |
| Admin       | `ADMIN_EMAIL` / `ADMIN_PASSWORD`             | Yes      | Admin tests skip          |
| Manager     | `MANAGER_EMAIL` / `MANAGER_PASSWORD`         | Yes      | Manager tests skip        |
| Employee    | `EMPLOYEE_EMAIL` / `EMPLOYEE_PASSWORD`       | Yes      | Employee tests skip       |
| Lead        | `LEAD_EMAIL` / `LEAD_PASSWORD`               | Optional | Lead tests skip           |
| Leadership  | `LEADERSHIP_EMAIL` / `LEADERSHIP_PASSWORD`   | Optional | Admin account is used     |

> Never commit `.env`. It is already in `.gitignore`.

## Running tests

| Command                                                     | What it does                              |
|-------------------------------------------------------------|-------------------------------------------|
| `npm run test:chrome`                                       | All tests in Chrome (same as CI)          |
| `npm test`                                                  | All tests in Chrome, Firefox and Safari   |
| `npm run test:headed`                                       | Chrome with the browser window visible    |
| `npm run test:ui`                                           | Playwright UI mode, to pick and debug     |
| `npx playwright test tests/login.spec.ts --project=chromium`| One spec file                             |
| `npx playwright test -g "Manager" --project=chromium`       | Only tests whose name contains "Manager"  |

## What's tested

- **Login:** the login page loads; login and logout work
- **Action item creation:** create an item for a person and for a group
- **Projects:** Admin changes project health and posts an update; Employee and Manager can view and post updates but cannot change health
- **Dashboard filters:** filter by a Project, by No Project and by a Group, for Super Admin, Admin, Manager, Lead and Employee. Only matching items are listed, and the summary counts add up
- **Bulk Update:** Admin and Manager select 2 items they assigned and change status, priority and due date; each item is then found by key and checked
- **Leadership dashboard:** the total open, overdue, blocked and 7+ days late tiles are shown, and each value matches the breakdowns, aging buckets and action queue on the same page

### Notes on the suite

Some tests **change real QA data**: they create action items, post project updates and bulk-update items. Bulk Update only selects items from **"I assigned"**, because the app rejects items outside the user's scope. The Leadership page has **no "Critical" tile**, so that count is reported as a gap in the test result rather than checked. Filter tests use project and group names that have data in QA; if that data changes, update the role table at the top of `tests/dashboard-filters.spec.ts`.

## Reports and screenshots

```bash
npm run report            # Playwright HTML report
npm run allure:serve      # Allure report
```

Every test result carries **evidence screenshots** taken after each check passes (for example `Filter "Tracktion" - Individual assignments`), plus a **step screenshot** after every click and selection. Turn the step screenshots off with `ACTION_SCREENSHOTS=off`. Failed tests also keep a **screenshot and video**. Traces are off because they record the login password; type passwords only with `loginPage.enterPassword()` or `loginPage.login()`, never `fill()`, which shows them in the reports.

## CI (GitHub Actions)

`.github/workflows/playwright-qa.yml` runs `npm run test:chrome` on every push and pull request to `main`, with 1 worker and 2 retries. Reports are uploaded as the `tracktion-qa-test-reports` artifact and kept for 15 days.

Add every variable from the Accounts table as a **repository secret** (Settings → Secrets and variables → Actions). Secrets are read when a job starts, so **re-run the job** after adding or changing one.

## Project structure

```
tests/        Specs: test steps and checks only
pages/        Page objects: locators and actions for each page
fixtures/     Hands page objects to tests (loginPage, dashboardPage, ...)
test-data/    Logins read from .env
utils/        Step screenshot after every action
.github/      CI workflow
```

## Adding a test

1. Create `pages/MyPage.ts` extending `BasePage`, with its locators and actions.
2. Register it in `fixtures/test-fixtures.ts`:
   ```ts
   myPage: async ({ page }, use) => { await use(new MyPage(page)); },
   ```
3. Write `tests/my-feature.spec.ts`:
   ```ts
   import { test, expect } from '../fixtures/test-fixtures';

   test('does something', async ({ loginPage, myPage }) => {
     // ...
     await myPage.captureScreenshot('Result');   // optional evidence screenshot
   });
   ```

## Troubleshooting

| Problem                                                    | Fix                                                      |
|------------------------------------------------------------|----------------------------------------------------------|
| `Missing env variable: X`                                  | Add `X` to `.env`, or as a repository secret in CI       |
| `Dashboard did not load (app error): ... API is unreachable` | The QA backend dropped the request. Re-run, or use `--workers=1` |
| Many tests skipped in CI                                   | Role secrets are missing. Add them and re-run the job    |
| Failures only when running in parallel                     | The QA backend struggles under load. Use `--workers=1`   |

## Adding a new page

1. Create `pages/XyzPage.ts` (extends `BasePage`)
2. Register it as a fixture in `fixtures/test-fixtures.ts`
3. Use it in a test: `async ({ xyzPage }) => {...}`

