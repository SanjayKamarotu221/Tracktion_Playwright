import { test } from '../../fixtures/test-fixtures';
import { superAdminUser, hasCredentials } from '../../test-data/users';

test.describe('TC-SMO-020', () => {
  test.describe.configure({ timeout: 120_000 });

  test('TC-SMO-020: action item with No end date is created and saved without a due date', async ({
    loginPage,
    dashboardPage,
  }) => {
    test.skip(!hasCredentials('USER'), 'USER (Super Admin) credentials are not configured');
    const title = `AUTO TC-SMO-020 ${Date.now()}`;

    await loginPage.open();
    await loginPage.login(superAdminUser.email, superAdminUser.password);
    await dashboardPage.verifyDashboardLoaded();

    await dashboardPage.createNoEndDateItem(title, 'TestUser2', [
      { label: 'Flipkart', url: 'https://www.flipkart.com' },
      { label: 'Amazon', url: 'https://www.amazon.in' },
    ]);

    await dashboardPage.verifyNoEndDateItemSaved(title);
  });
});
