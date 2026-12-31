import { test } from "../../fixtures/test-fixtures";
import { adminUser, hasCredentials } from "../../test-data/users";

test("TC-SMO-021: Assign To and Project fields filter matching suggestions", async ({
  loginPage,
  dashboardPage,
  newactionitem,
}) => {
  test.skip(!hasCredentials("ADMIN"), "ADMIN credentials are not configured");

  await loginPage.open();
  await loginPage.login(adminUser.email, adminUser.password);
  await dashboardPage.verifyDashboardLoaded();
  await dashboardPage.openNewActionItem();
  await newactionitem.verifyNewActionPopup();

  await newactionitem.verifyIndividualAssigneeTypeahead();
  await newactionitem.verifyGroupAssigneeTypeahead();
  await newactionitem.verifyProjectTypeahead();
  await newactionitem.closeForm();
});
