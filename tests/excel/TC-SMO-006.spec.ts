import { test } from '../../fixtures/test-fixtures';
import { superAdminUser } from '../../test-data/users';

test.describe.configure({ timeout: 180_000 });

test('TC-SMO-006: title search and due date range filter show only matching action items, alone and combined', async ({
  loginPage,
  dashboardPage,
}) => {
  const stamp = Date.now();
  const assignee = 'Automation Employee';
  const searchText = `AUTO TC-SMO-006 ${stamp} match`;
  const inside = `${searchText} inside`;
  const before = `${searchText} before`;
  const after = `${searchText} after`;
  const other = `AUTO TC-SMO-006 ${stamp} other inside`;

  const today = new Date();
  const nextMonth = (day: number) => new Date(today.getFullYear(), today.getMonth() + 1, day);
  const from = nextMonth(10);
  const to = nextMonth(20);

  await loginPage.open();
  await loginPage.login(superAdminUser.email, superAdminUser.password);
  await dashboardPage.verifyDashboardLoaded();

  const items = [
    { title: inside, due: nextMonth(15) },
    { title: before, due: nextMonth(5) },
    { title: after, due: nextMonth(25) },
    { title: other, due: nextMonth(15) },
  ];
  for (const item of items) {
    await dashboardPage.createDatedItem(item.title, assignee, item.due);
    await dashboardPage.verifyDatedItemListed(item.title, item.due);
  }

  // Title search alone
  await dashboardPage.openDashboard();
  await dashboardPage.verifyTitleSearchResults(searchText, [inside, before, after]);

  // Due date range alone
  await dashboardPage.searchActionItem('');
  await dashboardPage.applyDueDateRange(from, to);
  await dashboardPage.verifyDueDateRangeResults(from, to, [inside, other], [before, after]);

  // Both together
  await dashboardPage.verifyTitleSearchResults(searchText, [inside]);
});
