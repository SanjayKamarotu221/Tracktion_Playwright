import { test } from "../../fixtures/test-fixtures";
import { employeeUser, hasCredentials, superAdminUser } from "../../test-data/users";

test.describe.configure({ timeout: 180_000 });

let ownItem: { key: string; title: string } | undefined;
let cleanupAssigneeName = "";

test.afterEach(async ({ loginPage, dashboardPage }) => {
  if (!ownItem) return;

  await loginPage.clearSession();
  await loginPage.open();
  await loginPage.login(superAdminUser.email, superAdminUser.password);
  await dashboardPage.verifyDashboardLoaded();
  await dashboardPage.openItemDetails(ownItem.key, ownItem.title);
  await dashboardPage.changeItemAssignee(ownItem.key, cleanupAssigneeName);
  await dashboardPage.deleteOwnActionItem(ownItem.title);
  ownItem = undefined;
  cleanupAssigneeName = "";
});

test("TC-SMO-017: checklist progress updates when items are checked and unchecked", async ({
  loginPage,
  dashboardPage,
  usersPage,
}) => {
  test.skip(!hasCredentials("USER"), "USER credentials are not configured");
  test.skip(!hasCredentials("EMPLOYEE"), "EMPLOYEE credentials are not configured");

  const stamp = Date.now();
  const title = `AUTO TC-SMO-017 ${stamp}`;
  const tasks = Array.from({ length: 5 }, (_, index) => `${title} item ${index + 1}`);

  await loginPage.open();
  await loginPage.login(superAdminUser.email, superAdminUser.password);
  await dashboardPage.verifyDashboardLoaded();

  await usersPage.openUsers();
  cleanupAssigneeName = await usersPage.readDisplayName(employeeUser.email);
  await dashboardPage.openDashboard();

  ownItem = await dashboardPage.createOwnIndividualItem(title, "Super Admin", "Super Admin");
  await dashboardPage.openChecklist(title, "Checklist");

  for (let index = 0; index < tasks.length; index += 1) {
    await dashboardPage.addChecklistItem(tasks[index], `0/${index + 1}`);
  }

  await dashboardPage.closeChecklist();
  await dashboardPage.verifyChecklistSaved(title, "0/5", tasks, []);
  await dashboardPage.closeChecklist();
  await dashboardPage.verifyChecklistRowProgress(title, "0/5");
  await dashboardPage.openChecklist(title, "0/5");

  for (let index = 0; index < 3; index += 1) {
    await dashboardPage.setChecklistItemCompleted(tasks[index], true);
    const progress = `${index + 1}/5`;
    await dashboardPage.verifyChecklistDialogProgress(progress);
    await dashboardPage.verifyChecklistRowProgress(title, progress);
  }

  await dashboardPage.setChecklistItemCompleted(tasks[0], false);
  await dashboardPage.verifyChecklistDialogProgress("2/5");
  await dashboardPage.verifyChecklistRowProgress(title, "2/5");
});
