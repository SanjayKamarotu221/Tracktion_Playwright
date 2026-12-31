import { test, expect } from "../../fixtures/test-fixtures";
import {
  superAdminUser,
  employeeUser,
  managerUser,
  hasCredentials,
} from "../../test-data/users";

test.describe("Restrict Project Update Health and Status Access by User Role", () => {
  test.describe.configure({ timeout: 180_000 });

  let projectName = "";

  test.afterEach(async ({ loginPage, dashboardPage, projectsPage }) => {
    if (!projectName) return;

    await dashboardPage.clearSession();
    await loginPage.open();
    await loginPage.login(superAdminUser.email, superAdminUser.password);
    await dashboardPage.verifyDashboardLoaded();

    await projectsPage.deleteOwnProject(projectName);
    projectName = "";
  });

  test("TC-REG-002: Employee and Manager cannot change project health through direct API requests", async ({
    loginPage,
    dashboardPage,
    usersPage,
    projectsPage,
  }) => {
    test.skip(
      !hasCredentials("USER") ||
        !hasCredentials("EMPLOYEE") ||
        !hasCredentials("MANAGER"),
      "Required USER, EMPLOYEE or MANAGER credentials are missing",
    );

    const stamp = Date.now();

    const adminUiComment = `AUTO TC-REG-002 admin UI ${stamp}`;
    const adminDirectComment = `AUTO TC-REG-002 admin direct ${stamp}`;

    await loginPage.open();
    await loginPage.login(superAdminUser.email, superAdminUser.password);
    await dashboardPage.verifyDashboardLoaded();

    // Create a test project as Super Admin
    await projectsPage.openProjects();

    projectName = `AUTO TC-REG-002 ${stamp}`;

    const projectPath = await projectsPage.createProject(projectName);

    // Add Employee and Manager as project members, so a refusal cannot come from not belonging to the project
    await usersPage.openUsers();
    const employeeName = await usersPage.readDisplayName(employeeUser.email);
    const managerName = await usersPage.readDisplayName(managerUser.email);
    await projectsPage.openProjectByPath(projectPath, projectName);

    for (const name of [employeeName, managerName]) {
      await projectsPage.addProjectMember(name, "Member");
      await projectsPage.verifyProjectMember(name, "Member");
    }

    // Capture valid Super Admin health update request
    const healthRequest = await projectsPage.postHealthUpdateCapturingRequest(
      "At Risk",
      adminUiComment,
    );

    await projectsPage.verifyHealthAndUpdates("At Risk", [adminUiComment], []);

    // Verify Super Admin can change project health directly
    const adminStatus = await projectsPage.sendHealthUpdateDirectly(
      healthRequest,
      healthRequest,
      { status: "At Risk", comment: adminUiComment },
      { status: "Off Track", comment: adminDirectComment },
    );

    expect(
      adminStatus,
      "Super Admin should be allowed to change project health",
    ).toBeLessThan(300);

    await projectsPage.verifyHealthAndUpdates(
      "Off Track",
      [adminDirectComment],
      [],
    );

    // Test Employee and Manager independently
    const restrictedUsers = [
      {
        role: "Employee",
        user: employeeUser,
        uiComment: `AUTO TC-REG-002 Employee UI ${stamp}`,
        directComment: `AUTO TC-REG-002 Employee direct ${stamp}`,
      },
      {
        role: "Manager",
        user: managerUser,
        uiComment: `AUTO TC-REG-002 Manager UI ${stamp}`,
        directComment: `AUTO TC-REG-002 Manager direct ${stamp}`,
      },
    ];

    for (const restrictedUser of restrictedUsers) {
      // Login with restricted role
      await dashboardPage.clearSession();

      await loginPage.open();

      await loginPage.login(
        restrictedUser.user.email,
        restrictedUser.user.password,
      );

      await dashboardPage.verifyDashboardLoaded();

      await projectsPage.openProjectByPath(projectPath, projectName);

      // Verify health control is hidden
      await projectsPage.verifyHealthControlHidden();

      // Capture an authenticated request from this user's session
      const userRequest = await projectsPage.postCommentCapturingRequest(
        restrictedUser.uiComment,
      );

      // Attempt direct health update using restricted user's session
      const restrictedStatus = await projectsPage.sendHealthUpdateDirectly(
        healthRequest,
        userRequest,
        { status: "At Risk", comment: adminUiComment },
        {
          status: "On Hold",
          comment: restrictedUser.directComment,
        },
      );

      expect(
        restrictedStatus,
        `${restrictedUser.role} request must not fail due to server error`,
      ).toBeLessThan(500);

      expect(
        restrictedStatus,
        `${restrictedUser.role} session must be accepted, otherwise the restriction is not tested`,
      ).not.toBe(401);

      // The server may refuse the request, or save the comment and ignore the health
      await projectsPage.verifyHealthUnchangedByDirectRequest(
        projectName,
        "Off Track",
        restrictedUser.directComment,
        restrictedStatus < 300,
      );
    }

    // Verify final project state using Super Admin
    await dashboardPage.clearSession();

    await loginPage.open();

    await loginPage.login(superAdminUser.email, superAdminUser.password);

    await dashboardPage.verifyDashboardLoaded();

    await projectsPage.openProjectByPath(projectPath, projectName);

    await projectsPage.verifyHealthAndUpdates(
      "Off Track",
      [adminDirectComment],
      [],
    );
  });
});
