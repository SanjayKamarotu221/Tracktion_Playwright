import { test } from '../../fixtures/test-fixtures';
import { superAdminUser, employeeUser, hasCredentials } from '../../test-data/users';

const now = new Date();
// The 15th of next month: a future date with no month-end ambiguity
const year = now.getFullYear();
const month = now.getMonth() + 1;
const dueDate = new Date(year, month, 15);

const cases = [
  { repeat: 'Daily', nextDueDate: new Date(year, month, 16) },
  { repeat: 'Weekly', nextDueDate: new Date(year, month, 22) },
  { repeat: 'Monthly', nextDueDate: new Date(year, month + 1, 15) },
] as const;

test.describe('Recurring action items', () => {
  test.describe.configure({ timeout: 120_000 });

  for (const { repeat, nextDueDate } of cases) {
    test(`TC-SMO-010: completing a ${repeat} item creates the next Pending occurrence with the same details and advanced due date`, async ({ loginPage, dashboardPage, usersPage }) => {
      test.skip(!hasCredentials('EMPLOYEE'), 'EMPLOYEE credentials are needed for the assignee');

      const title = `AUTO TC-SMO-010 ${Date.now()} ${repeat}`;
      const description = `Description of ${title}`;

      await loginPage.open();
      await loginPage.login(superAdminUser.email, superAdminUser.password);
      await dashboardPage.verifyDashboardLoaded();

      await usersPage.openUsers();
      const assignee = await usersPage.readDisplayName(employeeUser.email);

      await dashboardPage.openDashboard();
      await dashboardPage.createDatedItem(title, assignee, dueDate, repeat, description);
      await dashboardPage.verifyDatedItemListed(title, dueDate);
      const original = await dashboardPage.readListedItem(title);

      await dashboardPage.changeRowStatus(title, 'Completed');

      await dashboardPage.verifyNextOccurrence(title, original, {
        description,
        priority: 'Low',
        assignee,
        repeat,
        dueDate: nextDueDate,
      });
    });
  }
});
