import { test } from '../../fixtures/test-fixtures';
import { superAdminUser } from '../../test-data/users';

test.describe.configure({ timeout: 120_000 });

test('TC-REG-007: Clear filters resets the filters and restores all action item counts', async ({ loginPage, dashboardPage }) => {
  await loginPage.open();
  await loginPage.login(superAdminUser.email, superAdminUser.password);
  await dashboardPage.verifyDashboardLoaded();

  await dashboardPage.verifyClearFiltersResetsResults([
    { filter: 'Status', option: 'Pending' },
    { filter: 'Priority', option: 'Low' },
  ]);
});
