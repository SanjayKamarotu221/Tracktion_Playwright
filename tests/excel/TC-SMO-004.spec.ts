import { test, expect } from '../../fixtures/test-fixtures';
import { adminUser, managerUser, employeeUser, hasCredentials } from '../../test-data/users';

test.describe('TC-SMO-004', () => {
  test.describe.configure({ timeout: 180_000 });

  test('TC-SMO-004: Employee sees status and checklist of an assigned item, completes it, and the Manager sees Completed', async ({
    loginPage,
    dashboardPage,
    usersPage,
  }) => {
    test.skip(!hasCredentials('ADMIN'), 'ADMIN credentials are not set');
    test.skip(!hasCredentials('MANAGER'), 'MANAGER credentials are not set');
    test.skip(!hasCredentials('EMPLOYEE'), 'EMPLOYEE credentials are not set');

    const stamp = Date.now();
    const title = `AUTO TC-SMO-004 ${stamp}`;
    const subTask = `Sub-task ${stamp}`;

    const signInAs = async (user: { email: string; password: string }) => {
      await dashboardPage.clearSession();
      await loginPage.open();
      await loginPage.login(user.email, user.password);
      await dashboardPage.verifyDashboardLoaded();
    };

    await loginPage.open();
    await loginPage.login(adminUser.email, adminUser.password);
    await dashboardPage.verifyDashboardLoaded();
    await usersPage.openUsers();
    const employeeName = await usersPage.readDisplayName(employeeUser.email);
    expect(employeeName, 'display name of the Employee account').not.toBe('');

    await signInAs(managerUser);
    await dashboardPage.createAssignedItemWithDetails(title, employeeName, {
      description: `Description ${stamp}`,
      subTask,
      linkLabel: `Jira ${stamp}`,
      linkUrl: `https://example.atlassian.net/browse/AUTO-${stamp}`,
    });
    await dashboardPage.verifyItemListedInView('I assigned', title, 'Pending');

    await signInAs(employeeUser);
    await dashboardPage.verifyItemListedInView('Assigned to me', title, 'Pending');
    await dashboardPage.openChecklist(title, '0/1');
    await dashboardPage.verifyChecklistItemShown(subTask);
    await dashboardPage.closeChecklist();

    for (const status of ['In Progress', 'Completed'] as const) {
      await dashboardPage.changeRowStatus(title, status);
      await dashboardPage.verifyItemListedInView('Assigned to me', title, status);
    }

    await signInAs(managerUser);
    await dashboardPage.verifyItemListedInView('I assigned', title, 'Completed');
  });
});
