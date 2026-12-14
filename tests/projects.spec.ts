
import { test } from "../fixtures/test-fixtures";
import { ProjectsPage } from "../pages/ProjectsPage";
import { adminUser, hasCredentials } from "../test-data/users";


test("Admin can change Project Update Health status", async (
  { loginPage, projectsPage },
  testInfo
) => {
  test.skip(!hasCredentials("ADMIN"), "ADMIN_EMAIL / ADMIN_PASSWORD not set");

  // Step 1: Login as Admin
  await loginPage.open();
  await loginPage.login(adminUser.email, adminUser.password);

  // Step 2: Navigate to Projects
  await projectsPage.openProjects();
  await projectsPage.verifyProjectsPageLoaded();

  // Step 3: Select a project
  await projectsPage.selectProject("projects or testing v5fs0k");
  await projectsPage.verifyProjectOpened("projects or testing v5fs0k");

  // Step 4: Verify Project Update Health section
  await projectsPage.verifyProjectUpdateHealthVisible();

  // Step 5: Update Health status and post comment
  // Unique per run so the posted update can be found among earlier runs' updates
  const comment = `${ProjectsPage.ADMIN_UPDATE_PREFIX} Run ${Date.now()}`;

  await projectsPage.postProjectUpdate("At Risk", comment);

  // Step 6: Verify updated Health status
  await projectsPage.verifyProjectHealthStatus("At Risk");

  // Step 7: Verify posted comment
  await projectsPage.verifyProjectUpdateComment(comment);

  // Step 8: Capture screenshot after successful update
  await projectsPage.captureProjectHealthScreenshot(testInfo);
});
