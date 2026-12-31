import { test } from "../../fixtures/test-fixtures";
import { managerUser, hasCredentials } from "../../test-data/users";

test("TC-SMO-015: Manager's filtered status report shows consistent counts and completion percentage", async ({
  loginPage,
  statusReportPage,
}) => {
  test.skip(!hasCredentials("MANAGER"), "MANAGER_EMAIL / MANAGER_PASSWORD not set");

  await loginPage.open();
  await loginPage.login(managerUser.email, managerUser.password);
  await statusReportPage.open();

  let filteredCount = await statusReportPage.readFilteredCount();
  await test.step("Filter by category using Project", async () => {
    filteredCount = await statusReportPage.filterByProject("TestOps_Project", filteredCount);
  });
  await test.step("Filter by person", async () => {
    filteredCount = await statusReportPage.filterByAssignee("Hothri", filteredCount);
  });
  await test.step("Filter by status", async () => {
    await statusReportPage.filterByStatus("Pending");
  });
  await test.step("Filter by due date", async () => {
    filteredCount = await statusReportPage.filterByDueDate(
      { day: "28", month: "December", year: "2026" },
      filteredCount
    );
  });
  await test.step("Filter by priority", async () => {
    await statusReportPage.filterByPriority("High");
  });

  await statusReportPage.verifyFilteredSummary();
  await statusReportPage.captureScreenshot("Manager filtered status report");
});
