import { test } from '../../fixtures/test-fixtures';
import { adminUser } from '../../test-data/users';

test.describe('Tracktion - Create and assign action item', { tag: '@smoke' }, () => {
  test('Admin creates a high-priority item assigned to Sanjay Kamarotu', async ({
    loginPage,
    dashboardPage,
    newactionitem,
  }) => {
    await loginPage.open();
    await loginPage.login(adminUser.email, adminUser.password);
    await dashboardPage.verifyDashboardLoaded();
    await dashboardPage.openNewActionItem();
    await newactionitem.verifyNewActionPopup();

    const assigneeName = 'Sanjay Kamarotu';
    const actionItem = await newactionitem.createHighPriorityActionItem(assigneeName);
    await dashboardPage.verifyCreatedActionItem(
      actionItem.title,
      'High',
      actionItem.dueDate,
      assigneeName,
    );
  });
});
