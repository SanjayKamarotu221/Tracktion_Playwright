
import { test, expect } from "../fixtures/test-fixtures";
import { managerUser, hasCredentials } from "../test-data/users";

test("Manager can view and post Project Updates", async (
  { loginPage, projectsPage },
  testInfo
) => {
  test.skip(!hasCredentials("MANAGER"), "MANAGER_EMAIL / MANAGER_PASSWORD not set");

  // Step 1: Open Login page
  await loginPage.open();

  // Step 2: Check which account is being loaded
  console.log("Manager account:", managerUser.email);

  // Step 3: Enter Manager email
  await loginPage.emailInput.fill(managerUser.email);

  // Verify the email field contains Manager email
  await expect(loginPage.emailInput).toHaveValue(managerUser.email);

  // Step 4: Enter Manager password and login
  await loginPage.passwordInput.fill(managerUser.password);
  await loginPage.signInButton.click();

  // Step 5: Navigate to Projects
  await projectsPage.openProjects();
  await projectsPage.verifyProjectsPageLoaded();

  // Step 6: Select a project
  await projectsPage.selectProject("projects or testing v5fs0k");
  await projectsPage.verifyProjectOpened("projects or testing v5fs0k");

  // Step 7: Verify Manager permissions
  await projectsPage.verifyEmployeeProjectUpdatePermissions();

  // Step 8: Capture screenshot
  await projectsPage.captureProjectHealthScreenshot(testInfo);
});
