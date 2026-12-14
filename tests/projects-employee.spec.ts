
import { test } from "../fixtures/test-fixtures";
import { employeeUser, hasCredentials } from "../test-data/users";

test("Employee can view and post Project Updates", async (
  { loginPage, projectsPage },
  testInfo
) => {
  test.skip(!hasCredentials("EMPLOYEE"), "EMPLOYEE_EMAIL / EMPLOYEE_PASSWORD not set");

  // Step 1: Login as Employee
  await loginPage.open();
  await loginPage.login(employeeUser.email, employeeUser.password);

  // Step 2: Navigate to Projects
  await projectsPage.openProjects();
  await projectsPage.verifyProjectsPageLoaded();

  // Step 3: Select a project
  await projectsPage.selectProject("projects or testing v5fs0k");
  await projectsPage.verifyProjectOpened("projects or testing v5fs0k");

  // Step 4: Verify Employee permissions
  await projectsPage.verifyEmployeeProjectUpdatePermissions();

  // Step 5: Capture screenshot after verification
  await projectsPage.captureProjectHealthScreenshot(testInfo);
});
