import { test } from '../../fixtures/test-fixtures';
import { superAdminUser } from '../../test-data/users';
import type { TicketDetails } from '../../pages/TicketsPage';

test.describe('My Tickets - edit', () => {
  test.describe.configure({ timeout: 120_000 });

  test('TC-SMO-047: User edits an existing ticket and the saved changes are listed', async ({
    loginPage,
    dashboardPage,
    ticketsPage,
  }) => {
    const stamp = Date.now();
    const subject = `AUTO TC-SMO-047 ${stamp}`;
    const updated: TicketDetails = {
      subject: `${subject} edited`,
      priority: 'High',
      description: `Edited description ${stamp}`,
    };

    await loginPage.open();
    await loginPage.login(superAdminUser.email, superAdminUser.password);
    await dashboardPage.verifyDashboardLoaded();

    const ticketId = await dashboardPage.submitTicket(subject, `Original description ${stamp}`);

    await ticketsPage.openMyTicketsView();
    await ticketsPage.findTicket(ticketId);
    await ticketsPage.openEditTicket(ticketId, subject);
    await ticketsPage.editTicket(ticketId, updated);
    await ticketsPage.saveTicket(ticketId);

    await ticketsPage.verifyTicketRow(ticketId, updated);
    await ticketsPage.verifyTicketSaved(ticketId, updated);
  });
});
