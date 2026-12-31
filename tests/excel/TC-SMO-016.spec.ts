import { test } from "../../fixtures/test-fixtures";
import { adminUser, employeeUser, hasCredentials } from "../../test-data/users";

test.describe.configure({ timeout: 180_000 });

let ownItemTitle = "";

test.afterEach(async ({ dashboardPage }) => {
  if (!ownItemTitle) return;
  await dashboardPage.deleteOwnActionItem(ownItemTitle);
  ownItemTitle = "";
});

test("TC-SMO-016: supporting link is clickable and remains saved after reload", async ({
  loginPage,
  dashboardPage,
  usersPage,
}) => {
  test.skip(!hasCredentials("ADMIN"), "ADMIN credentials are not configured");
  test.skip(!hasCredentials("EMPLOYEE"), "EMPLOYEE credentials are not configured");

  const stamp = Date.now();
  const title = `AUTO TC-SMO-016 ${stamp}`;
  const linkLabel = `Supporting link ${stamp}`;
  const linkUrl = `https://example.com/tracktion/TC-SMO-016/${stamp}`;

  await loginPage.open();
  await loginPage.login(adminUser.email, adminUser.password);
  await dashboardPage.verifyDashboardLoaded();

  await usersPage.openUsers();
  const assigneeName = await usersPage.readDisplayName(employeeUser.email);
  await dashboardPage.openDashboard();

  ownItemTitle = title;
  await dashboardPage.createOwnIndividualItem(title, assigneeName, "Team Lead");

  await dashboardPage.openSupportingLinks(title);
  await dashboardPage.addSupportingLink(linkLabel, linkUrl);
  await dashboardPage.closeSupportingLinks();

  await dashboardPage.verifySupportingLinkSaved(title, linkLabel, linkUrl);
  await dashboardPage.closeSupportingLinks();
});
