import { test, expect } from '../../fixtures/test-fixtures';
import { validUser } from '../../test-data/users';

const invalidUser = {
  email: 'invalid-user@example.invalid',
  password: 'not-a-real-password',
};

test.describe('Tracktion - Sign in', { tag: '@smoke' }, () => {
  test('Login page elements visible', async ({ loginPage }) => {
    // 1. Open a fresh logged-out login page and verify its available sign-in controls.
    await loginPage.open();
    await loginPage.verifyLoginPageLoaded();
    await expect(loginPage.emailInput).toBeVisible();
    await expect(loginPage.passwordInput).toBeVisible();
    await expect(loginPage.signInButton).toBeVisible();
  });

  test('Empty credentials are rejected', async ({ loginPage, dashboardPage, page }) => {
    // 2. Submit the login form empty and verify visible validation with no authenticated workspace.
    await loginPage.open();
    await loginPage.signInButton.click();
    await expect(loginPage.loginError).toHaveText('Please enter a valid email address');
    await expect(loginPage.emailInput).toHaveValue('');
    await expect(loginPage.passwordInput).toHaveValue('');
    await expect(page).toHaveURL(/\/login$/);
    await expect(dashboardPage.main).toBeHidden();
  });

  test('Valid credentials reach the Employee workspace and survive refresh', async ({ loginPage, dashboardPage, page }) => {
    // 3. Sign in with the configured valid user, verify the workspace, then refresh and verify it again.
    await loginPage.open();
    await loginPage.login(validUser.email, validUser.password);
    await dashboardPage.verifyDashboardLoaded();
    await page.reload();
    await dashboardPage.verifyDashboardLoaded();
  });

  test('Invalid credentials are rejected', async ({ loginPage, dashboardPage, page }) => {
    // 4. Submit a made-up invalid account in a fresh logged-out context and verify protected content stays hidden.
    await loginPage.open();
    await expect(loginPage.login(invalidUser.email, invalidUser.password)).rejects.toThrow('Invalid credentials');
    await expect(loginPage.loginError).toHaveText('Invalid credentials');
    await expect(page).toHaveURL(/\/login$/);
    await expect(dashboardPage.main).toBeHidden();
  });

  
});






























