import { test, expect } from "../../fixtures/test-fixtures";
import {adminUser,managerUser,employeeUser,leadUser,hasCredentials,Credentials,} from "../../test-data/users";

async function submitAndVerifyTicket(loginPage: import("../../pages/LoginPage").LoginPage,dashboardPage: import("../../pages/DashboardPage").DashboardPage,user: Credentials,role: string,
) {
  await test.step(`Login as ${role}`, async () => {
    await loginPage.open();
    await loginPage.login(user.email, user.password);
    await dashboardPage.verifyDashboardLoaded();
  });

  await test.step("Open My Tickets from the profile menu", async () => {
    await dashboardPage.openMyTickets();
  });

  const subject = `TC-SMO-027 ticket ${Date.now()}`;
  let ticketId = "";
  await test.step("Submit a support ticket", async () => {
    ticketId = await dashboardPage.submitTicket(
      subject,
      "Automated verification ticket created for TC-SMO-027.",
    );
  });

  await test.step("Verify the ticket is created with a unique ID", async () => {
    await dashboardPage.verifyTicketCreated(subject, ticketId);
  });
}

test.describe("TC-SMO-027: My Tickets profile menu and ticket submission", () => {
  test.describe.configure({ timeout: 90_000 });

  test("TC-SMO-027: Admin can submit a ticket", async ({
    loginPage,
    dashboardPage,
  }) => {
    test.skip(!hasCredentials("ADMIN"), "ADMIN_EMAIL / ADMIN_PASSWORD not set");
    await submitAndVerifyTicket(loginPage, dashboardPage, adminUser, "Admin");
  });

  test("TC-SMO-027: Manager can submit a ticket", async ({
    loginPage,
    dashboardPage,
  }) => {
    test.skip(!hasCredentials("MANAGER"), "MANAGER_EMAIL / MANAGER_PASSWORD not set");
    await submitAndVerifyTicket(loginPage, dashboardPage, managerUser, "Manager");
  });

  test("TC-SMO-027: Lead can submit a ticket", async ({
    loginPage,
    dashboardPage,
  }) => {
    test.skip(!hasCredentials("LEAD"), "LEAD_EMAIL / LEAD_PASSWORD not set");
    await submitAndVerifyTicket(loginPage, dashboardPage, leadUser, "Lead");
  });

  test("TC-SMO-027: Employee can submit a ticket", async ({
    loginPage,
    dashboardPage,
  }) => {
    test.skip(!hasCredentials("EMPLOYEE"), "EMPLOYEE_EMAIL / EMPLOYEE_PASSWORD not set");
    await submitAndVerifyTicket(loginPage, dashboardPage, employeeUser, "Employee");
  });
});
