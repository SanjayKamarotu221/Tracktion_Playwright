# PLAYWDEMO - Playwright + TypeScript Framework

Simple Page Object Model (POM) framework.

## Folder structure
```
pages/        -> Each page = 1 class (locators + actions)
fixtures/     -> Page objects 
test-data/    -> Test data (credentials .env)
tests/        -> Only test steps (*.spec.ts)
.env          -> BASE_URL, USER_EMAIL, USER_PASSWORD 
```

## Setup
```
npm install
npx playwright install
cp .env.example .env     # then fill your values
```

## Run
```
npm test                 # all tests, all browsers
npm run test:chrome      # chromium only
npm run test:headed      # browser 
npm run test:ui          # Playwright UI mode
npm run report           # open HTML report
npm run codegen          # record locators
```

## New page add cheyali ante
1. `pages/XyzPage.ts`  (extends BasePage)
2. `fixtures/test-fixtures.ts` 
3. Test lo `async ({ xyzPage }) => {...}` 
