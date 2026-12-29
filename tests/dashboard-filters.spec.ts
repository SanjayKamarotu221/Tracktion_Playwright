import { test, expect } from '../fixtures/test-fixtures';
import { DashboardPage, NO_PROJECT_OPTION } from '../pages/DashboardPage';
import {Credentials, adminUser, employeeUser, hasCredentials, leadUser, managerUser, superAdminUser,} from '../test-data/users';

/**
 * Scenario: Filter dashboard by Project, No Project, and Group Name.
 * Data-driven per role. project/group must exist in that role's filter options
 * and have at least one action item visible to that role in QA.
 */
type RoleData = {
  role: string;
  envPrefix: string;
  user: Credentials;
  project: string;
  group: string;
};

const ROLES: RoleData[] = [
  { role: 'Super Admin', envPrefix: 'USER',     user: superAdminUser, project: 'Tracktion', group: 'Test Team' },
  { role: 'Admin',       envPrefix: 'ADMIN',    user: adminUser,      project: 'Tracktion', group: 'Test Team' },
  { role: 'Manager',     envPrefix: 'MANAGER',  user: managerUser,    project: 'Tracktion', group: 'Test Team' },
  { role: 'Lead',        envPrefix: 'LEAD',     user: leadUser,       project: 'Tracktion', group: 'Regression Group for MVP 2' },
  { role: 'Employee',    envPrefix: 'EMPLOYEE', user: employeeUser,   project: 'QA Test',   group: 'Test Team' },
];

/** Value shown in the table's Project column / on group cards for items without a project. */
const NO_PROJECT_CELL = '—';
const NO_PROJECT_CARD = 'No project';

/** Checks both sections list only items of `project` and that counts add up. */
async function verifyProjectFilter(dashboard: DashboardPage, project: string, baselineTotal: number) {
  const isNoProject = project === NO_PROJECT_OPTION;
  const expectedCell = isNoProject ? NO_PROJECT_CELL : project;
  const expectedCard = isNoProject ? NO_PROJECT_CARD : project;

  // Tiles refresh asynchronously after a filter change, so retry until they settle.
  let total = 0;
  await expect(async () => {
    total = await dashboard.verifySummaryConsistent();
    expect(total, 'filtered Total should not exceed the unfiltered Total').toBeLessThanOrEqual(baselineTotal);
    expect(total, `there should be action items for "${project}"`).toBeGreaterThan(0);
  }).toPass({ timeout: 15_000 });

  const individual = await dashboard.sectionCount('Individual assignments');
  const group = await dashboard.sectionCount('Group assignments');

  await test.step(`Individual assignments list only "${expectedCell}" (${individual})`, async () => {
    await dashboard.showSection('Individual assignments');
    const pageSize = await dashboard.pageSize();
    await expect(async () => {
      const projects = await dashboard.visibleRowProjects();
      expect(projects).toHaveLength(Math.min(individual, pageSize));
      for (const p of projects) expect(p, 'Project column').toBe(expectedCell);
    }).toPass({ timeout: 10_000 });
    await dashboard.captureScreenshot(`Filter "${project}" - Individual assignments`);
  });

  await test.step(`Group assignments list only "${expectedCard}" (${group})`, async () => {
    await dashboard.showSection('Group assignments');
    const pageSize = await dashboard.pageSize();
    await expect(async () => {
      const projects = await dashboard.visibleGroupCardProjects();
      expect(projects).toHaveLength(Math.min(group, pageSize));
      for (const p of projects) expect(p, 'group card project').toBe(expectedCard);
    }).toPass({ timeout: 10_000 });
    await dashboard.captureScreenshot(`Filter "${project}" - Group assignments`);
  });
}

for (const data of ROLES) {
  test.describe(`Dashboard filters - ${data.role}`, { tag: ['@regression', '@TC-SMO-005'] }, () => {
    let baselineTotal = 0;

    test.beforeEach(async ({ loginPage, dashboardPage }) => {
      test.skip(!hasCredentials(data.envPrefix),
        `${data.envPrefix}_EMAIL / ${data.envPrefix}_PASSWORD not set in .env`);

      await loginPage.open();
      await loginPage.login(data.user.email, data.user.password);
      await dashboardPage.verifyDashboardLoaded();

      await expect(async () => {
        baselineTotal = await dashboardPage.verifySummaryConsistent();
        expect(baselineTotal).toBeGreaterThan(0);
      }).toPass({ timeout: 15_000 });
      await dashboardPage.captureScreenshot(`${data.role} - Dashboard before filtering`);
    });

    test(`${data.role}: filter by Project "${data.project}"`, async ({ dashboardPage }) => {
      await dashboardPage.applySingleFilter('Project', data.project);
      await verifyProjectFilter(dashboardPage, data.project, baselineTotal);
    });

    test(`${data.role}: filter by No Project`, async ({ dashboardPage }) => {
      await dashboardPage.applySingleFilter('Project', NO_PROJECT_OPTION);
      await verifyProjectFilter(dashboardPage, NO_PROJECT_OPTION, baselineTotal);
    });

    test(`${data.role}: filter by Group "${data.group}"`, async ({ dashboardPage }) => {
      await dashboardPage.applySingleFilter('Group', data.group);

      let total = 0;
      await expect(async () => {
        total = await dashboardPage.verifySummaryConsistent();
        expect(total).toBeLessThanOrEqual(baselineTotal);
        expect(total, `there should be action items for group "${data.group}"`).toBeGreaterThan(0);
        expect(await dashboardPage.sectionCount('Individual assignments'),'a group filter leaves no individual assignments').toBe(0);}).toPass({ timeout: 15_000 });

      await dashboardPage.showSection('Group assignments');
      const pageSize = await dashboardPage.pageSize();
      await expect(async () => {
        const groups = await dashboardPage.visibleGroupCardGroups();
        expect(groups).toHaveLength(Math.min(total, pageSize));
        for (const g of groups) expect(g, 'group card group name').toBe(data.group);
      }).toPass({ timeout: 10_000 });
      await dashboardPage.captureScreenshot(`Filter Group "${data.group}" - Group assignments`);
    });
  });
}
