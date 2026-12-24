import { test, expect } from '../../fixtures/test-fixtures';
import { superAdminUser } from '../../test-data/users';

test.describe('Sub-tasks / Checklist', () => {
  test.describe.configure({ timeout: 120_000 });

  test('TC-REG-036: edited checklist item is saved, deleted item is removed and progress count updates', async ({
    loginPage,
    dashboardPage,
  }) => {
    const title = `AUTO TC-REG-036 ${Date.now()}`;
    const itemA = `${title} item A`;
    const itemB = `${title} item B`;
    const editedA = `${itemA} edited`;

    await loginPage.open();
    await loginPage.login(superAdminUser.email, superAdminUser.password);
    await dashboardPage.verifyDashboardLoaded();

    const item = await dashboardPage.createOwnIndividualItem(title, 'Super Admin', 'Super Admin');
    expect(item.title).toBe(title);

    await dashboardPage.openChecklist(title, 'Checklist');
    await dashboardPage.addChecklistItem(itemA, '0/1');
    await dashboardPage.addChecklistItem(itemB, '0/2');

    await dashboardPage.editChecklistItem(itemA, editedA);
    await dashboardPage.deleteChecklistItem(itemB, '0/1');
    await dashboardPage.closeChecklist();

    await dashboardPage.verifyChecklistSaved(title, '0/1', [editedA], [itemA, itemB]);
  });
});
