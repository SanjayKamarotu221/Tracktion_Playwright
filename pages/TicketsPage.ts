import { expect, Locator } from '@playwright/test';
import { BasePage } from './BasePage';

export interface TicketDetails {
  subject: string;
  priority: 'Low' | 'Medium' | 'High';
  description: string;
}

export class TicketsPage extends BasePage {
  readonly ticketsLink: Locator = this.page.getByRole('link', { name: 'Tickets', exact: true });
  readonly heading: Locator = this.page.getByRole('heading', { name: 'Tickets', level: 1, exact: true });
  readonly myTicketsButton: Locator = this.page.getByRole('button', { name: 'My tickets', exact: true });
  readonly searchInput: Locator = this.page.getByRole('textbox', { name: /^Search tickets by subject, submitter or number/ });
  readonly editMenuItem: Locator = this.page.getByRole('menuitem', { name: 'Edit', exact: true });

  private ticketRow(ticketId: string): Locator {
    return this.page.getByRole('row').filter({ hasText: new RegExp(`${ticketId}(?!\\d)`) });
  }

  private editDialog(ticketId: string): Locator {
    return this.page.getByRole('dialog', { name: `Edit Ticket ${ticketId}`, exact: true });
  }

  private subjectInput(ticketId: string): Locator {
    return this.editDialog(ticketId).getByRole('textbox', { name: 'Subject *', exact: true });
  }

  private prioritySelect(ticketId: string): Locator {
    return this.editDialog(ticketId).getByRole('combobox', { name: 'Priority *', exact: true });
  }

  private descriptionInput(ticketId: string): Locator {
    return this.editDialog(ticketId).getByRole('textbox', { name: /^Description/ });
  }

  private async showMyTickets() {
    await this.myTicketsButton.click();
    await expect(this.myTicketsButton).toHaveAttribute('aria-pressed', 'true');
  }

  async openMyTicketsView() {
    await this.ticketsLink.click();
    await expect(this.heading).toBeVisible();
    await this.showMyTickets();
  }

  async findTicket(ticketId: string) {
    await this.findRecord({
      search: this.searchInput,
      text: ticketId,
      record: this.ticketRow(ticketId),
      prepare: async () => { await this.showMyTickets(); },
    });
  }

  async openEditTicket(ticketId: string, currentSubject: string) {
    await this.ticketRow(ticketId).getByRole('button', { name: 'More actions', exact: true }).click();
    await this.editMenuItem.click();
    await expect(this.editDialog(ticketId)).toBeVisible();
    await expect(this.subjectInput(ticketId)).toHaveValue(currentSubject);
  }

  async editTicket(ticketId: string, details: TicketDetails) {
    await this.subjectInput(ticketId).fill(details.subject);
    await this.prioritySelect(ticketId).selectOption({ label: details.priority });
    await this.descriptionInput(ticketId).fill(details.description);
  }

  async saveTicket(ticketId: string) {
    await this.editDialog(ticketId).getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect(this.page.getByText(`Ticket ${ticketId} updated`, { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(this.editDialog(ticketId)).toBeHidden();
  }

  async verifyTicketRow(ticketId: string, details: TicketDetails) {
    const row = this.ticketRow(ticketId);
    await expect(row.getByRole('button', { name: details.subject, exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(row.getByText(details.priority, { exact: true })).toBeVisible();
  }

  /** Reloads and checks the values the server returns in the edit form. */
  async verifyTicketSaved(ticketId: string, details: TicketDetails) {
    await expect(async () => {
      await this.page.reload();
      await this.showMyTickets();
      await this.searchInput.fill(ticketId);
      await this.openEditTicket(ticketId, details.subject);
      await expect(this.prioritySelect(ticketId).locator('option:checked')).toHaveText(details.priority, { timeout: 2_000 });
      await expect(this.descriptionInput(ticketId)).toHaveValue(details.description, { timeout: 2_000 });
    }, 'saved ticket changes not shown after 30 s and several refreshes').toPass({ timeout: 30_000, intervals: [2_000] });
    await this.captureScreenshot('ticket-changes-saved');
    await this.editDialog(ticketId).getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(this.editDialog(ticketId)).toBeHidden();
  }
}
