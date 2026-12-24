import { test } from '../../fixtures/test-fixtures';
import { superAdminUser } from '../../test-data/users';

test('TC-SMO-044: Group dropdown shows member count and the members (up to 8) with names and initials', async ({
  loginPage,
  dashboardPage,
}) => {
  await loginPage.open();
  await loginPage.login(superAdminUser.email, superAdminUser.password);
  await dashboardPage.verifyDashboardLoaded();

  const group = await dashboardPage.selectGroupWithUpToEightMembers();

  await dashboardPage.verifySelectedGroupShown(group);
  await dashboardPage.verifyGroupMembers(group);
});
