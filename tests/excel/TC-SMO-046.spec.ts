import { test, expect } from '../../fixtures/test-fixtures';
import { superAdminUser, hasCredentials } from '../../test-data/users';

test.describe('Personal Tasks status cards', () => {
  test.describe.configure({ timeout: 120_000 });

  test('TC-SMO-046: Clicking a status card filters the task list correctly', async ({
    loginPage,
    personalTasksPage,
  }) => {
    test.skip(!hasCredentials('USER'), 'USER credentials are not configured');

    await loginPage.open();
    await loginPage.login(superAdminUser.email, superAdminUser.password);
    await personalTasksPage.openPersonalTasks();

    const allTasks = await personalTasksPage.readAllTasks();
    expect(allTasks.length).toBeGreaterThan(0);

    for (const card of ['Pending', 'In Progress', 'Completed', 'Overdue'] as const) {
      await test.step(`Filter by the ${card} card`, async () => {
        await personalTasksPage.filterByStatusCard(card);
        await personalTasksPage.verifyStatusFilter(card, allTasks);
        await personalTasksPage.captureScreenshot(`TC-SMO-046 ${card}`);
      });
    }
  });
});
