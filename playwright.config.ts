import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '.env') });

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // The QA backend drops API calls ("the API is unreachable") when about 5 users log in at once
  workers: process.env.CI ? 1 : 2,
  timeout: 60_000,
  expect: { timeout: 7_000 },

reporter: [
    ['list'],
    // In CI, also report each failure as an annotation on the GitHub run
    ...(process.env.CI ? [['github'] as const] : []),
    ['html', { open: 'never' }],
    [
      'allure-playwright',
      {
        resultsDir: 'allure-results',
      },
    ],
  ],

  use: {
    baseURL: process.env.BASE_URL,
    // Off: a trace records the login request with the password, and CI uploads the reports of this public repo
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'],
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
      
     } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1920, height: 1080 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1920, height: 1080 } } },
  ],
});


