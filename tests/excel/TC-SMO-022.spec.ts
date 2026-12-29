import { test, expect } from '../../fixtures/test-fixtures';
import { adminUser, hasCredentials } from '../../test-data/users';

test.describe('Group assignment edit', () => {
  test.describe.configure({ timeout: 120_000 });

  test('TC-SMO-022: Admin edits a Group Assignment and the shared group record is updated', async ({ loginPage, dashboardPage }) => {
    test.skip(!hasCredentials('ADMIN'), 'ADMIN credentials are not configured');

    const title = `AUTO TC-SMO-022 ${Date.now()}`;
    const changes = {
      title: `${title} edited`,
      description: 'Updated by the TC-SMO-022 automation',
      priority: 'High',
      dueDate: '30-11-2031',
    };

    await loginPage.open();
    await loginPage.login(adminUser.email, adminUser.password);
    await dashboardPage.verifyDashboardLoaded();

    const group = await dashboardPage.createGroupAssignment(title, 'Medium', '31-12-2030');
    const members = await dashboardPage.editGroupAssignment(title, changes);
    expect(members, 'the edit should apply to at least one member').toBeGreaterThan(0);

    await dashboardPage.verifyGroupAssignmentSaved(changes, group.name, members);
  });
});
