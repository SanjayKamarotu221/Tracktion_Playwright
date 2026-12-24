import { test, expect } from '../../fixtures/test-fixtures';
import { adminUser, targetUser, hasCredentials } from '../../test-data/users';

test.describe('Deactivate user confirmation pop-up (Admin)', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  // Set only once TARGET was seen Active and the test is about to open the pop-up.
  let restoreNeeded = false;

  test.beforeEach(() => {
    restoreNeeded = false;
    test.skip(!hasCredentials('ADMIN'), 'ADMIN account is not configured');
    test.skip(!hasCredentials('TARGET'), 'TARGET account is not configured');
  });

  test.afterEach(async ({ loginPage, dashboardPage, usersPage }) => {
    if (!restoreNeeded) return;
    await loginPage.open();
    await loginPage.clearSession();
    await loginPage.open();
    await loginPage.login(adminUser.email, adminUser.password);
    await dashboardPage.verifyDashboardLoaded();
    await usersPage.restoreUser(targetUser.email);
  });

  test('TC-REG-063: cancelling the deactivate pop-up closes it and the user stays Active', async ({ loginPage, dashboardPage, usersPage }) => {
    await loginPage.open();
    await loginPage.login(adminUser.email, adminUser.password);
    await dashboardPage.verifyDashboardLoaded();

    await usersPage.openUsers();
    await usersPage.findUser(targetUser.email);
    await usersPage.verifyUserStatus(targetUser.email, 'Active');

    restoreNeeded = true;
    await usersPage.openDeactivateConfirmation(targetUser.email);
    await usersPage.cancelDeactivation();

    await usersPage.verifyUserStatus(targetUser.email, 'Active');
    await usersPage.verifyUserActiveAfterReload(targetUser.email);
  });
});
