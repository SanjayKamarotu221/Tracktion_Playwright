import { test, expect } from '../../fixtures/test-fixtures';
import { employeeUser, managerUser, adminUser, hasCredentials } from '../../test-data/users';

const accounts = [
  { role: 'Employee', user: employeeUser },
  { role: 'Manager', user: managerUser },
  { role: 'Admin', user: adminUser },
];

test.describe('TC-SMO-018 personal tasks', () => {
  test.describe.configure({ timeout: 180_000 });

  for (const { role, user } of accounts) {
    test(`TC-SMO-018: ${role} creates a personal task with a Task ID, changes its status, and the other roles do not see it`, async ({ loginPage, personalTasksPage }) => {
      test.skip(
        !hasCredentials('EMPLOYEE') || !hasCredentials('MANAGER') || !hasCredentials('ADMIN'),
        'EMPLOYEE, MANAGER and ADMIN credentials are required',
      );
      const title = `AUTO TC-SMO-018 ${role} ${Date.now()}`;

      await loginPage.open();
      await loginPage.login(user.email, user.password);
      await personalTasksPage.openPersonalTasks();
      await personalTasksPage.createTask(title, 'Medium');
      const taskId = await personalTasksPage.verifyTaskListed(title, 'Medium', 'Pending');
      expect(taskId).toMatch(/^PT-\d+$/);

      await personalTasksPage.verifyTaskIdIsUnique(taskId, title);
      await personalTasksPage.verifyTaskDetails(title, taskId);
      await personalTasksPage.verifyTaskActionsOffered(title);
      await personalTasksPage.changeTaskStatus(title, 'In Progress');
      await personalTasksPage.verifyTaskListed(title, 'Medium', 'In Progress');

      for (const other of accounts.filter((account) => account.role !== role)) {
        await loginPage.clearSession();
        await loginPage.open();
        await loginPage.login(other.user.email, other.user.password);
        await personalTasksPage.openPersonalTasks();
        await personalTasksPage.verifyTaskNotVisible(title);
      }
    });
  }
});
