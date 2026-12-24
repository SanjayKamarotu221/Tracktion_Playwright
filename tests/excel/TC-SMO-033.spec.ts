import { test } from '../../fixtures/test-fixtures';
import { adminUser, superAdminUser, targetUser, hasCredentials, Credentials } from '../../test-data/users';

const actors = [
  { role: 'Admin', prefix: 'ADMIN', user: adminUser },
  { role: 'Super Admin', prefix: 'USER', user: superAdminUser },
];

test.describe('Deactivate and activate users', () => {
  // 'default': one after the other, because both tests change the same TARGET account
  test.describe.configure({ mode: 'default', timeout: 120_000 });

  let restoreAs: Credentials | undefined;

  test.afterEach(async ({ loginPage, dashboardPage, usersPage }) => {
    if (!restoreAs) return;
    await loginPage.clearSession();
    await loginPage.open();
    await loginPage.login(restoreAs.email, restoreAs.password);
    await dashboardPage.verifyDashboardLoaded();
    await usersPage.restoreUser(targetUser.email);
    restoreAs = undefined;
  });

  for (const actor of actors) {
    test(`TC-SMO-033: ${actor.role} deactivates and re-activates a user`, async ({ loginPage, dashboardPage, usersPage }) => {
      test.skip(!hasCredentials(actor.prefix), `${actor.prefix} credentials are not configured`);
      test.skip(!hasCredentials('TARGET'), 'TARGET credentials are not configured');

      await loginPage.open();
      await loginPage.login(actor.user.email, actor.user.password);
      await dashboardPage.verifyDashboardLoaded();
      await usersPage.openUsers();
      await usersPage.findUser(targetUser.email);
      await usersPage.verifyUserStatus(targetUser.email, 'Active');

      restoreAs = actor.user;
      await usersPage.deactivateUser(targetUser.email);
      await usersPage.verifyUserStatus(targetUser.email, 'Deactivated');

      await usersPage.activateUser(targetUser.email);
      await usersPage.verifyUserStatus(targetUser.email, 'Active');
      restoreAs = undefined;

      await dashboardPage.logout();
      await loginPage.open();
      await loginPage.login(targetUser.email, targetUser.password);
      await dashboardPage.verifyMyItemsLoaded(); // TARGET is a plain Employee
      await usersPage.verifyNoUserManagement();
    });
  }
});
