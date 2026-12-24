import { test } from '../../fixtures/test-fixtures';
import { superAdminUser, hasCredentials } from '../../test-data/users';

test.describe.configure({ mode: 'serial', timeout: 120_000 });

test('TC-SMO-043: edit assignee of an existing item from one individual to another', async ({
  loginPage,
  dashboardPage,
}) => {
  test.skip(!hasCredentials('USER'), 'Super Admin credentials are not configured');

  await loginPage.open();
  await loginPage.login(superAdminUser.email, superAdminUser.password);
  await dashboardPage.verifyDashboardLoaded();

  // Eligible individual listed in the Assign To dropdown.
  const employeeName = 'Automation Test';

  const item = await dashboardPage.createOwnIndividualItem(
    `AUTO TC-SMO-043 ${Date.now()}`,
    'Automation Employee',
  );
  await dashboardPage.openItemDetails(item.key, item.title);

  await dashboardPage.changeItemAssignee(item.key, employeeName);
  await dashboardPage.verifyItemRowAssignee(item.key, employeeName);

  await dashboardPage.openDashboard();
  await dashboardPage.searchActionItem(item.title);
  await dashboardPage.openItemDetails(item.key, item.title);
  await dashboardPage.verifyItemDetailsAssignee(item.key, employeeName);
});

test.fixme('TC-SMO-043: change assignment type to Group and offer only eligible groups', async () => {
  // Not automated: the group picker was never observed and the group eligibility rule is not defined.
});
