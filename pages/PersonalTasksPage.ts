import { expect, Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

export type StatusCard = 'Pending' | 'In Progress' | 'Completed' | 'Overdue';

export type PersonalTask = { id: string; status: string; due: string };

const PAGE_SIZE = 30;

export class PersonalTasksPage extends BasePage {
  readonly personalTasksLink: Locator;
  readonly heading: Locator;
  readonly main: Locator;
  readonly taskRows: Locator;
  readonly taskIds: Locator;
  readonly pageSizeSelect: Locator;
  readonly nextPageButton: Locator;
  readonly firstPageButton: Locator;

  constructor(page: Page) {
    super(page);
    this.personalTasksLink = page.getByRole('link', { name: 'Personal Tasks', exact: true });
    this.heading = page.getByRole('heading', { name: 'Personal Tasks', level: 1 });
    this.main = page.getByRole('main');
    this.taskRows = page
      .getByRole('table', { name: 'Personal tasks' })
      .getByRole('row')
      .filter({ has: page.getByRole('combobox', { name: /^Change status for / }) });
    this.taskIds = this.taskRows.getByRole('button', { name: /^PT-\d+$/ });
    this.pageSizeSelect = page.getByRole('combobox', { name: 'Records per page' });
    this.nextPageButton = page.getByRole('button', { name: 'Next page', exact: true });
    this.firstPageButton = page.getByRole('button', { name: 'Page 1', exact: true });
  }

  statusCard(name: StatusCard | 'Total'): Locator {
    return this.main.getByRole('button', { name: new RegExp(`^${name} \\d+`) });
  }

  async openPersonalTasks() {
    await this.personalTasksLink.click();
    await expect(this.heading).toBeVisible();
    await expect(this.taskRows.first()).toBeVisible();
  }

  async readAllTasks(): Promise<PersonalTask[]> {
    await this.pageSizeSelect.selectOption({ label: `${PAGE_SIZE} / page` });
    const totalText = this.statusCard('Total').getByRole('paragraph').nth(1);
    await expect(totalText).toHaveText(/^[1-9]\d*$/);
    const total = Number(await totalText.innerText());
    await expect(this.main.getByText(new RegExp(`^${total} tasks?$`))).toBeVisible();

    const tasks: PersonalTask[] = [];
    while (tasks.length < total) {
      await expect(this.taskRows).toHaveCount(Math.min(total - tasks.length, PAGE_SIZE));
      for (const row of await this.taskRows.all()) {
        tasks.push({
          id: (await row.getByRole('button', { name: /^PT-\d+$/ }).innerText()).trim(),
          status: (await row.locator('option:checked').innerText()).trim(),
          due: (await row.getByRole('cell').nth(4).innerText()).trim(),
        });
      }
      if (tasks.length < total) {
        const previousFirstId = await this.taskIds.first().innerText();
        await this.nextPageButton.click();
        await expect(this.taskIds.first()).not.toHaveText(previousFirstId);
      }
    }
    if (total > PAGE_SIZE) await this.firstPageButton.click();
    return tasks;
  }

  async filterByStatusCard(name: StatusCard) {
    await this.statusCard(name).click();
  }

  async verifyStatusFilter(name: StatusCard, allTasks: PersonalTask[]) {
    const expected = allTasks.filter((task) =>
      name === 'Overdue' ? task.status !== 'Completed' && this.isPastDue(task.due) : task.status === name,
    );
    const card = this.statusCard(name);
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await expect(card.getByRole('paragraph').nth(1)).toHaveText(String(expected.length));
    await expect(this.main.getByText(new RegExp(`^${expected.length} tasks?$`))).toBeVisible();

    let checked = 0;
    do {
      const pageTasks = expected.slice(checked, checked + PAGE_SIZE);
      await expect(this.taskIds).toHaveText(pageTasks.map((task) => task.id));
      for (let i = 0; i < pageTasks.length; i++) {
        const row = this.taskRows.nth(i);
        const selectedStatus = row.locator('option:checked');
        if (name === 'Overdue') {
          await expect(selectedStatus).not.toHaveText('Completed');
          const due = (await row.getByRole('cell').nth(4).innerText()).trim();
          expect(this.isPastDue(due), `${pageTasks[i].id} due ${due} should be past due`).toBe(true);
        } else {
          await expect(selectedStatus).toHaveText(name);
        }
      }
      checked += pageTasks.length;
      if (checked < expected.length) await this.nextPageButton.click();
    } while (checked < expected.length);
  }

  /** Due dates are shown as dd-mm-yyyy. */
  private isPastDue(due: string): boolean {
    const match = due.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (!match) return false;
    const [, day, month, year] = match.map(Number);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(year, month - 1, day) < today;
  }

  // ---------- Create, view and manage one task ----------

  private taskSearch(): Locator {
    return this.page.getByRole('textbox', { name: /^Search personal tasks by title or ID/ });
  }

  private taskRow(title: string): Locator {
    return this.taskRows.filter({ has: this.page.getByRole('button', { name: title, exact: true }) });
  }

  async createTask(title: string, priority: 'Low' | 'Medium' | 'High') {
    await this.page.getByRole('button', { name: 'New Task', exact: true }).click();
    const dialog = this.page.getByRole('dialog', { name: 'New personal task' });
    await dialog.getByRole('textbox', { name: 'TITLE' }).fill(title);
    await dialog.getByRole('combobox', { name: 'PRIORITY' }).selectOption({ label: priority });
    await dialog.getByRole('button', { name: 'Create task', exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  }

  /** Searches the task by its unique title, checks priority and status, and returns its ID. */
  async verifyTaskListed(title: string, priority: string, status: string): Promise<string> {
    const row = this.taskRow(title);
    await this.findRecord({ search: this.taskSearch(), text: title, record: row });
    await expect(row.getByRole('cell', { name: priority, exact: true })).toBeVisible();
    await expect(row.locator('option:checked')).toHaveText(status);
    return (await row.getByRole('button', { name: /^PT-\d+$/ }).innerText()).trim();
  }

  async verifyTaskIdIsUnique(taskId: string, title: string) {
    await this.taskSearch().fill(taskId);
    await expect(this.taskRows).toHaveCount(1);
    await expect(this.taskRow(title)).toBeVisible();
  }

  async verifyTaskDetails(title: string, taskId: string) {
    await this.taskRow(title).getByRole('button', { name: title, exact: true }).click();
    const dialog = this.page.getByRole('dialog', { name: title, exact: true });
    await expect(dialog.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(dialog).toContainText(taskId);
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  async verifyTaskActionsOffered(title: string) {
    const row = this.taskRow(title);
    await expect(row.getByRole('button', { name: `Edit "${title}"`, exact: true })).toBeEnabled();
    await expect(row.getByRole('button', { name: `Delete "${title}"`, exact: true })).toBeEnabled();
  }

  async changeTaskStatus(title: string, status: StatusCard) {
    // Wait for the save to be answered, so a later refresh cannot cancel it.
    const saved = this.page.waitForResponse((response) => !['GET', 'OPTIONS'].includes(response.request().method()) && response.ok());
    await this.taskRow(title).getByRole('combobox', { name: `Change status for ${title}`, exact: true }).selectOption({ label: status });
    await saved;
    await this.page.reload();
  }

  /** Call after openPersonalTasks(), which waits for this account's tasks to load. */
  async verifyTaskNotVisible(title: string) {
    await this.taskSearch().fill(title);
    await expect(this.page.getByText('No tasks match the current filter.', { exact: true })).toBeVisible();
    await expect(this.taskRow(title)).toHaveCount(0);
  }
}
