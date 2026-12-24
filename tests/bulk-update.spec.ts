import { test } from "../fixtures/test-fixtures";
import { DashboardPage } from "../pages/DashboardPage";
import { LoginPage } from "../pages/LoginPage";
import {
  adminUser,
  managerUser,
  Credentials,
  hasCredentials,
} from "../test-data/users";

/** DD-MM-YYYY, the format the Bulk Update "Due Date" field and the table use. */
function formatDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${date.getFullYear()}`;
}

/**
 * A due date 10-60 days ahead, different on most runs, so each run proves the
 * update was applied rather than re-checking values left by an earlier run.
 */
function futureDueDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 10 + Math.floor(Math.random() * 51));
  return formatDate(date);
}

async function performBulkUpdate(
  loginPage: LoginPage,
  dashboardPage: DashboardPage,
  user: Credentials,
  role: string,
) {
  const status = { label: "In Progress", value: "IN_PROGRESS" };
  const priority = "High";
  const dueDate = futureDueDate();

  await test.step(`Login as ${role}`, async () => {
    await loginPage.open();
    await loginPage.login(user.email, user.password);
    await dashboardPage.verifyDashboardLoaded();
  });

  const keys = await test.step("Select two items the user assigned", async () => {
    // Only items within the user's scope can be bulk updated.
    await dashboardPage.showItemsIAssigned();
    const selected = await dashboardPage.selectActionItems(2);
    console.log(`${role} selected items:`, selected);
    await dashboardPage.captureScreenshot(`${role} - items selected`);
    return selected;
  });

  await test.step(`Bulk update to ${status.label} / ${priority} / ${dueDate}`, async () => {
    await dashboardPage.openBulkUpdate();
    await dashboardPage.updateSelectedActionItems(status.label, priority, dueDate);
  });

  await test.step(`Verify ${keys.join(", ")} were updated`, async () => {
    for (const key of keys) {
      await dashboardPage.verifyBulkUpdatedActionItem(
        key, status.value, priority, dueDate, `${role} - ${key} after bulk update`,
      );
    }
  });
}

test.describe("Bulk Update - Admin and Manager", { tag: "@TC-SMO-011" }, () => {
  // Login, select, update and search-verify two items: longer than the 30s default,
  // especially for Admin whose dashboard holds ~500 items.
  test.describe.configure({ timeout: 90_000 });

  test("Admin can bulk update multiple action items", async ({
    loginPage,
    dashboardPage,
  }) => {
    test.skip(!hasCredentials("ADMIN"), "ADMIN_EMAIL / ADMIN_PASSWORD not set");
    await performBulkUpdate(loginPage, dashboardPage, adminUser, "Admin");
  });

  test("Manager can bulk update multiple action items", async ({
    loginPage,
    dashboardPage,
  }) => {
    test.skip(!hasCredentials("MANAGER"), "MANAGER_EMAIL / MANAGER_PASSWORD not set");
    await performBulkUpdate(loginPage, dashboardPage, managerUser, "Manager");
  });
});
