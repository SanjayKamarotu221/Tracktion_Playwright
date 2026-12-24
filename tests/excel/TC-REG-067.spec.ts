import { test, expect } from '../../fixtures/test-fixtures';
import { adminUser, hasCredentials } from '../../test-data/users';

test.describe('Improve Member Selection in Manage Groups', () => {
  test.describe.configure({ timeout: 120_000 });

  test('TC-REG-067: member list shows exactly the members matching the role filter and search text', async ({ loginPage, groupsPage }) => {
    test.skip(!hasCredentials('ADMIN'), 'ADMIN credentials are not configured');

    await loginPage.open();
    await loginPage.login(adminUser.email, adminUser.password);
    await groupsPage.openGroups();
    await groupsPage.openNewGroupDialog();

    for (const role of ['Employee', 'Manager', 'Admin'] as const) {
      await test.step(`${role} filter combined with search`, async () => {
        await groupsPage.verifyRoleFilterWithSearch(role);
      });
    }

    await groupsPage.cancelNewGroup();
  });
});
