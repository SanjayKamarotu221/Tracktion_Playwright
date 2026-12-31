import { test } from "../../fixtures/test-fixtures";
import { adminUser, hasCredentials } from "../../test-data/users";

test("TC-REG-001: Admin cannot mark a project completed while linked items remain incomplete", async ({
  loginPage,
  projectsPage,
}) => {
  test.skip(!hasCredentials("ADMIN"), "ADMIN_EMAIL / ADMIN_PASSWORD not set");

  await loginPage.open();
  await loginPage.login(adminUser.email, adminUser.password);
  await projectsPage.openProjects();
  await projectsPage.verifyProjectsPageLoaded();

  await projectsPage.openProjectWithIncompleteItems();
  await projectsPage.verifyCompletedHealthStatusBlocked();
});
