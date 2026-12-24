import { test } from '../../fixtures/test-fixtures';
import {
  superAdminUser,
  adminUser,
  managerUser,
  leadUser,
  employeeUser,
  hasCredentials,
} from '../../test-data/users';

// Lead and Employee must choose a project before they can choose an assignee
const roles = [
  { role: 'Super Admin', prefix: 'USER', user: superAdminUser, projectRequired: false },
  { role: 'Admin', prefix: 'ADMIN', user: adminUser, projectRequired: false },
  { role: 'Manager', prefix: 'MANAGER', user: managerUser, projectRequired: false },
  { role: 'Lead', prefix: 'LEAD', user: leadUser, projectRequired: true },
  { role: 'Employee', prefix: 'EMPLOYEE', user: employeeUser, projectRequired: true },
];

for (const { role, prefix, user, projectRequired } of roles) {
  test(`TC-SMO-039: dropdowns default to Select and Assignee is mandatory (${role})`, async ({
    loginPage,
    dashboardPage,
    newactionitem,
  }) => {
    test.skip(!hasCredentials(prefix), `${role} credentials are not configured`);

    await test.step('Log in', async () => {
      await loginPage.open();
      await loginPage.login(user.email, user.password);
      await dashboardPage.verifyDashboardLoaded();
    });

    await test.step('Submit a Ticket dropdown defaults', async () => {
      await dashboardPage.verifyTicketFormDefaults();
    });

    await test.step('New Action Item defaults', async () => {
      await dashboardPage.navigate('/dashboard');
      await dashboardPage.verifyDashboardLoaded();
      await dashboardPage.openNewActionItem();
      await newactionitem.verifyFormDefaults(projectRequired);
      if (projectRequired) await newactionitem.selectFirstProject();
      await newactionitem.verifyAssigneeBlank();
    });

    await test.step('Submission without Assignee is blocked', async () => {
      await newactionitem.verifySubmitBlockedWithoutAssignee(`TC-SMO-039 no assignee ${Date.now()}`);
    });
  });
}
