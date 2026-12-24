import { test } from '../../fixtures/test-fixtures';
import { adminUser, leadUser, employeeUser, hasCredentials } from '../../test-data/users';

test.describe.configure({ timeout: 180_000 });

let ownProject = '';

// A hook and not a finally block: a cleanup problem is reported next to the real failure and never hides it
test.afterEach(async ({ loginPage, dashboardPage, projectsPage }) => {
  if (!ownProject) return;
  await loginPage.clearSession();
  await loginPage.open();
  await loginPage.login(adminUser.email, adminUser.password);
  await dashboardPage.verifyDashboardLoaded();
  await projectsPage.deleteOwnProject(ownProject);
  ownProject = '';
});

test('TC-SMO-023: Lead project role keeps the company role; Lead adds members and posts updates', async ({
  loginPage,
  dashboardPage,
  usersPage,
  projectsPage,
}) => {
  test.skip(!hasCredentials('ADMIN'), 'ADMIN credentials are not configured');
  test.skip(!hasCredentials('LEAD'), 'LEAD credentials are not configured');
  test.skip(!hasCredentials('EMPLOYEE'), 'EMPLOYEE credentials are not configured');

  const stamp = Date.now();
  const projectName = `AUTO TC-SMO-023 ${stamp}`;
  const update = `AUTO TC-SMO-023 update by Lead ${stamp}`;

  await loginPage.open();
  await loginPage.login(adminUser.email, adminUser.password);
  await dashboardPage.verifyDashboardLoaded();

  await usersPage.openUsers();
  const leadName = await usersPage.readDisplayName(leadUser.email);
  const employeeName = await usersPage.readDisplayName(employeeUser.email);

  await projectsPage.openProjects();
  ownProject = projectName;
  const projectPath = await projectsPage.createProject(projectName);

  await projectsPage.addProjectMember(leadName, 'Lead');
  await projectsPage.verifyProjectMember(leadName, 'Lead');

  await loginPage.clearSession();
  await loginPage.open();
  await loginPage.login(leadUser.email, leadUser.password);
  await dashboardPage.verifyDashboardLoaded();
  await dashboardPage.verifyProfileRoles(leadName, 'Employee', projectName);

  await projectsPage.openProjectByPath(projectPath, projectName);
  await projectsPage.addProjectMember(employeeName, 'Member');
  await projectsPage.verifyProjectMember(employeeName, 'Member');

  await projectsPage.postProgressComment(update);
  await projectsPage.verifyProjectUpdateComment(update);
});
