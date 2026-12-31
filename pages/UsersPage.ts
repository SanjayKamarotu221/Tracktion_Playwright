import { expect, Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class UsersPage extends BasePage {
  readonly usersLink: Locator;
  readonly projectsLink: Locator;
  readonly heading: Locator;
  readonly searchInput: Locator;
  readonly statusFilter: Locator;
  readonly confirmHeading: Locator;
  readonly confirmMessage: Locator;
  readonly cancelButton: Locator;
  readonly confirmDeactivateButton: Locator;
  readonly confirmActivateButton: Locator;
  readonly doneButton: Locator;

  constructor(page: Page) {
    super(page);
    this.usersLink = page.getByRole('link', { name: 'Users', exact: true });
    this.projectsLink = page.getByRole('link', { name: 'Projects', exact: true });
    this.heading = page.getByRole('heading', { name: 'Manage Users', exact: true });
    this.searchInput = page.getByRole('textbox', { name: 'Search people by name or email…' });
    this.statusFilter = page.getByRole('combobox', { name: 'Filter by status' });
    this.confirmHeading = page.getByRole('heading', { level: 2, name: /^Deactivate / });
    this.confirmMessage = page.getByRole('paragraph').filter({ hasText: 'will be deactivated' });
    this.cancelButton = page.getByRole('button', { name: 'Cancel', exact: true });
    this.confirmDeactivateButton = page.getByRole('button', { name: 'Yes, deactivate', exact: true });
    this.confirmActivateButton = page.getByRole('button', { name: /^Yes, (re-?)?activate/i });
    this.doneButton = page.getByRole('button', { name: 'Done', exact: true });
  }

  private userRow(email: string): Locator {
    const exactEmail = new RegExp(`^${escapeRegex(email)}$`, 'i');
    return this.page.getByRole('row').filter({ has: this.page.getByRole('cell', { name: exactEmail }) });
  }

  private activateButton(email: string): Locator {
    return this.userRow(email).getByRole('button', { name: /^(re-?)?activate\b/i });
  }

  private statusCell(email: string, status: 'Active' | 'Deactivated'): Locator {
    return this.userRow(email).getByRole('cell', { name: status, exact: true });
  }

  async openUsers() {
    await this.usersLink.click();
    await expect(this.heading).toBeVisible();
  }

  async findUser(email: string) {
    await this.findRecord({
      search: this.searchInput,
      text: email,
      record: this.userRow(email),
      prepare: async () => { await this.statusFilter.selectOption({ label: 'All statuses' }); },
    });
  }

  async verifyUserStatus(email: string, status: 'Active' | 'Deactivated') {
    await expect(this.statusCell(email, status)).toBeVisible();
    await this.captureScreenshot(`user-status-${status}`);
  }

  async deactivateUser(email: string) {
    const name = (await this.userRow(email).getByRole('cell').first().innerText()).trim();
    await this.userRow(email).getByRole('button', { name: `Deactivate ${name}`, exact: true }).click();
    await expect(this.confirmHeading).toHaveText(`Deactivate ${name}`);
    await expect(this.confirmMessage).toContainText(email, { ignoreCase: true });
    await expect(this.cancelButton).toBeVisible();
    await this.captureScreenshot('deactivate-confirmation');
    await this.confirmDeactivateButton.click();
    await this.verifyDeactivationMessage(name);
    await this.doneButton.click();
    await expect(this.confirmHeading).toBeHidden();
  }

  async verifyDeactivationMessage(name: string) {
    const message = new RegExp(
      `(successfully deactivated|deactivated successfully|(user|${escapeRegex(name)}) (has been |was )?deactivated)`,
      'i',
    );
    await expect(this.page.getByText(message).first()).toBeVisible();
  }

  async activateUser(email: string) {
    await this.activateButton(email).click();
    await expect(this.confirmActivateButton.or(this.statusCell(email, 'Active'))).toBeVisible();
    if (await this.confirmActivateButton.isVisible()) {
      await this.confirmActivateButton.click();
      await expect(this.page.getByText(/has been activated/i)).toBeVisible();
      await this.doneButton.click();
    }
  }

  async restoreUser(email: string) {
    await this.navigate('/users');
    await this.findUser(email);
    if (await this.activateButton(email).isVisible()) {
      await this.activateUser(email);
    }
    await this.verifyUserStatus(email, 'Active');
  }

  async readDisplayName(email: string): Promise<string> {
    let name = '';
    // A late unfiltered response can replace the search result after the row was found, so search again then
    await expect(async () => {
      await this.findUser(email);
      name = (await this.userRow(email).getByRole('cell').first().innerText({ timeout: 3_000 })).trim();
    }).toPass({ timeout: 40_000, intervals: [1_000] });
    return name;
  }

  async verifyNoUserManagement() {
    await expect(this.projectsLink).toBeVisible(); // every role has it: the menu is loaded
    await expect(this.usersLink).toBeHidden();
  }

  /** Clicks Deactivate in the user's row and checks the confirmation pop-up, without confirming. */
  async openDeactivateConfirmation(email: string) {
    const name = (await this.userRow(email).getByRole('cell').first().innerText()).trim();
    await this.userRow(email).getByRole('button', { name: `Deactivate ${name}`, exact: true }).click();
    await expect(this.confirmHeading).toHaveText(`Deactivate ${name}`);
    await expect(this.confirmMessage).toContainText(email, { ignoreCase: true });
    await expect(this.cancelButton).toBeVisible();
    await expect(this.confirmDeactivateButton).toBeVisible();
    await this.captureScreenshot('deactivate-confirmation');
  }

  async cancelDeactivation() {
    await this.cancelButton.click();
    await expect(this.confirmHeading).toBeHidden();
    await expect(this.confirmMessage).toBeHidden();
    await expect(this.confirmDeactivateButton).toBeHidden();
  }

  /** Reads the status again from the server. */
  async verifyUserActiveAfterReload(email: string) {
    await this.page.reload();
    await expect(this.heading).toBeVisible();
    await this.findUser(email);
    await this.verifyUserStatus(email, 'Active');
  }
}
