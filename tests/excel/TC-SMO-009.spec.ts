import { test, expect } from '../../fixtures/test-fixtures';
import { superAdminUser } from '../../test-data/users';

const ASSIGNEE = 'Automation Employee';
const REPEAT_OPTIONS = ['Daily', 'Weekly', 'Monthly'] as const;

function futureDate(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return date;
}

test.describe('Recurring action items', () => {
  test.describe.configure({ timeout: 120_000 });

  test.beforeEach(async ({ loginPage, dashboardPage }) => {
    await loginPage.open();
    await loginPage.login(superAdminUser.email, superAdminUser.password);
    await dashboardPage.verifyDashboardLoaded();
  });

  for (const repeat of REPEAT_OPTIONS) {
    test(`TC-SMO-009: new individually-assigned item is saved with Repeat ${repeat}`, async ({ dashboardPage }) => {
      const title = `AUTO TC-SMO-009 ${Date.now()} create ${repeat}`;

      await dashboardPage.createDatedItem(title, ASSIGNEE, futureDate(), repeat);

      await dashboardPage.verifySavedRepeat(title, repeat);
    });
  }

  test('TC-SMO-009: edited individually-assigned item is saved with Repeat Daily, Weekly and Monthly', async ({ dashboardPage }) => {
    const title = `AUTO TC-SMO-009 ${Date.now()} edit`;
    const dueDate = futureDate();
    await dashboardPage.createDatedItem(title, ASSIGNEE, dueDate);
    await dashboardPage.verifyDatedItemListed(title, dueDate);

    for (const repeat of REPEAT_OPTIONS) {
      await test.step(`Set Repeat to ${repeat}`, async () => {
        await dashboardPage.changeRepeat(title, repeat);
        await dashboardPage.verifySavedRepeat(title, repeat);
      });
    }
  });
});
