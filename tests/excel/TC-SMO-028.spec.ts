import { test } from '../../fixtures/test-fixtures';
import { LoginPage } from '../../pages/LoginPage';
import { ProjectsPage } from '../../pages/ProjectsPage';
import { adminUser, hasCredentials, superAdminUser } from '../../test-data/users';

test.describe('TC-SMO-028: Admin views only projects they are involved in', () => {
  // Every project page is opened to read its owner and members
  test.describe.configure({ timeout: 180_000 });

  test.beforeEach(() => {
    test.skip(!hasCredentials('ADMIN'), 'ADMIN_EMAIL / ADMIN_PASSWORD not set');
    test.skip(!process.env.ADMIN_NAME, 'ADMIN_NAME not set (the name the app shows for the Admin account)');
  });

  test('TC-SMO-028: Admin is owner or member of every project shown', async ({ loginPage, projectsPage }) => {
    await loginPage.open();
    await loginPage.login(adminUser.email, adminUser.password);
    await projectsPage.openProjects();

    const shown = await projectsPage.getListedProjects();
    await projectsPage.captureScreenshot('TC-SMO-028-admin-projects');
    await projectsPage.verifyPersonInvolvedInAll(shown, adminUser.name);
  });

  test('TC-SMO-028: projects hidden from Admin do not involve them', async ({ loginPage, projectsPage, browser }) => {
    test.skip(!hasCredentials('USER'), 'USER_EMAIL / USER_PASSWORD (Super Admin) not set');

    // Super Admin sees projects of other people. Listed first, so a project created meanwhile cannot look hidden.
    await loginPage.open();
    await loginPage.login(superAdminUser.email, superAdminUser.password);
    await projectsPage.openProjects();
    const all = await projectsPage.getListedProjects();

    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    const adminLogin = new LoginPage(adminPage);
    const adminProjects = new ProjectsPage(adminPage);
    await adminLogin.open();
    await adminLogin.login(adminUser.email, adminUser.password);
    await adminProjects.openProjects();
    const shown = new Set((await adminProjects.getListedProjects()).map((p) => p.path));
    await adminContext.close();

    const hidden = all.filter((p) => !shown.has(p.path));
    await projectsPage.verifyPersonInvolvedInNone(hidden, adminUser.name);
  });
});
