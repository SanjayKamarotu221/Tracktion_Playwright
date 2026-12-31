import { expect, Locator } from "@playwright/test";
import { BasePage } from "./BasePage";

type ReportStatus = "Pending" | "In Progress" | "Completed" | "Blocked";

interface ReportSummary {
  shown: number;
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
  blocked: number;
  completedPercentage: number;
}

export class StatusReportPage extends BasePage {
  private readonly main = this.page.getByRole("main");
  readonly heading = this.main.getByRole("heading", { name: "Team Status Report", exact: true });
  private readonly statusFilter = this.main.getByRole("combobox", { name: "Status", exact: true });
  private readonly priorityFilter = this.main.getByRole("combobox", { name: "Priority", exact: true });
  private readonly assigneeFilter = this.main.getByRole("combobox", { name: "Assignee", exact: true });
  private readonly projectFilter = this.main.getByRole("combobox", { name: "Project", exact: true });
  private readonly dueDateFilter = this.main.getByRole("button", {
    name: /^(Any|\d{2}-\d{2}-\d{4} – \d{2}-\d{2}-\d{4})$/,
  });
  private readonly filteredItems = this.main.getByText(/^Showing \d+ of \d+ items$/, { exact: true });
  private readonly totalSummary = this.main.getByRole("button", { name: /^Total \d+ Across all statuses$/ });
  private readonly pendingSummary = this.main.getByRole("button", { name: /^Pending \d+ \d+% of items$/ });
  private readonly inProgressSummary = this.main.getByRole("button", { name: /^In Progress \d+ \d+% of items$/ });
  private readonly completedSummary = this.main.getByRole("button", { name: /^Completed \d+ \d+% of total$/ });
  private readonly blockedSummary = this.main.getByRole("button", { name: /^Blocked \d+ .*overdue$/ });

  async open() {
    await this.navigate("/status-report");
    await expect(this.heading).toBeVisible();
    await expect(this.totalSummary).toBeVisible({ timeout: 30_000 });
    await expect(this.filteredItems).toHaveText(/^Showing \d+ of \d+ items$/, { timeout: 30_000 });
  }

  async readFilteredCount(): Promise<number> {
    const text = await this.filteredItems.innerText();
    const match = text.match(/^Showing (\d+) of \d+ items$/);
    if (!match) throw new Error(`Could not read the report's filtered item count: "${text}"`);
    return Number(match[1]);
  }

  async filterByProject(project: string, previousCount: number): Promise<number> {
    await this.selectFilter(this.projectFilter, "Project", project);
    return this.verifyCountWasReduced(previousCount, `Project "${project}"`);
  }

  async filterByAssignee(assignee: string, previousCount: number): Promise<number> {
    await this.selectFilter(this.assigneeFilter, "Assignee", assignee);
    return this.verifyCountWasReduced(previousCount, `Assignee "${assignee}"`);
  }

  async filterByStatus(status: ReportStatus) {
    await this.selectFilter(this.statusFilter, "Status", status);
    await expect
      .poll(
        async () => {
          const summary = await this.readSummary();
          const counts: Record<ReportStatus, number> = {
            Pending: summary.pending,
            "In Progress": summary.inProgress,
            Completed: summary.completed,
            Blocked: summary.blocked,
          };
          return Object.entries(counts).every(
            ([name, count]) => count === (name === status ? summary.total : 0)
          );
        },
        { timeout: 15_000, message: `Report summary should contain only ${status} items` }
      )
      .toBe(true);

    const summary = await this.readSummary();
    const counts: Record<ReportStatus, number> = {
      Pending: summary.pending,
      "In Progress": summary.inProgress,
      Completed: summary.completed,
      Blocked: summary.blocked,
    };
    for (const [name, count] of Object.entries(counts) as [ReportStatus, number][]) {
      expect(
        count,
        `${name} count should match the selected ${status} filter`
      ).toBe(name === status ? summary.total : 0);
    }
  }

  async filterByDueDate(date: { day: string; month: string; year: string }, previousCount: number): Promise<number> {
    await this.dueDateFilter.click();
    await this.main.getByRole("button", { name: "Choose month and year", exact: true }).click();
    await this.main.getByRole("combobox", { name: "Select month", exact: true }).selectOption({ label: date.month });
    await this.main.getByRole("combobox", { name: "Select year", exact: true }).selectOption({ label: date.year });

    const day = this.main.getByRole("button", { name: date.day, exact: true });
    await expect(day, `Due date ${date.day}-${date.month}-${date.year} should be uniquely selectable`).toHaveCount(1);
    await day.click();
    await day.click();
    await expect(this.dueDateFilter).toHaveText(
      `${date.day}-${this.monthNumber(date.month)}-${date.year} – ${date.day}-${this.monthNumber(date.month)}-${date.year}`
    );
    return this.verifyCountWasReduced(previousCount, `Due date ${date.day}-${date.month}-${date.year}`);
  }

  async filterByPriority(priority: string) {
    await this.selectFilter(this.priorityFilter, "Priority", priority);
    const summary = await this.readSummary();
    expect(summary.total, `Priority "${priority}" should retain matching report items`).toBeGreaterThan(0);
  }

  async verifyFilteredSummary(): Promise<ReportSummary> {
    const summary = await this.readSummary();
    expect(summary.total, "filtered report should contain matching items").toBeGreaterThan(0);
    expect(summary.shown, "the report should show all filtered items").toBe(summary.total);
    expect(
      summary.pending + summary.inProgress + summary.completed + summary.blocked,
      "status counts should add up to the filtered report total"
    ).toBe(summary.total);
    expect(
      summary.completedPercentage,
      "completion percentage should match Completed items in the filtered report"
    ).toBe(Math.round((summary.completed / summary.total) * 100));
    return summary;
  }

  private async selectFilter(filter: Locator, name: string, label: string) {
    const option = filter.getByRole("option", { name: label, exact: true });
    await expect(option, `${name} filter option "${label}" must be available`).toBeAttached();
    const selectedValue = await filter.selectOption({ label });
    expect(selectedValue, `${name} filter should select one option`).toHaveLength(1);
    await expect(filter, `${name} filter should select "${label}"`).toHaveValue(selectedValue[0]);
  }

  private async verifyCountWasReduced(previousCount: number, filterDescription: string): Promise<number> {
    await expect
      .poll(
        async () => {
          const count = await this.readFilteredCount();
          return count > 0 && count < previousCount;
        },
        { timeout: 15_000, message: `${filterDescription} should narrow to a non-empty report` }
      )
      .toBe(true);
    const count = await this.readFilteredCount();
    return count;
  }

  private async readSummary(): Promise<ReportSummary> {
    const [shownText, totalText, pendingText, inProgressText, completedText, blockedText] = await Promise.all([
      this.filteredItems.innerText(),
      this.totalSummary.innerText(),
      this.pendingSummary.innerText(),
      this.inProgressSummary.innerText(),
      this.completedSummary.innerText(),
      this.blockedSummary.innerText(),
    ]);
    const shownMatch = shownText.match(/^Showing (\d+) of \d+ items$/);
    if (!shownMatch) throw new Error(`Could not read the report's shown item count: "${shownText}"`);

    const total = this.countFromSummary(totalText, "Total");
    const completedPercentage = completedText.match(/(\d+)% of total/i)?.[1];
    if (completedPercentage === undefined) {
      throw new Error(`Could not read the completion percentage from "${completedText}"`);
    }

    return {
      shown: Number(shownMatch[1]),
      total,
      pending: this.countFromSummary(pendingText, "Pending"),
      inProgress: this.countFromSummary(inProgressText, "In Progress"),
      completed: this.countFromSummary(completedText, "Completed"),
      blocked: this.countFromSummary(blockedText, "Blocked"),
      completedPercentage: Number(completedPercentage),
    };
  }

  private countFromSummary(text: string, label: string): number {
    const normalized = text.replace(/\s+/g, " ").trim();
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const count = normalized.match(new RegExp(`^${escaped}\\s+(\\d+)\\b`, "i"))?.[1];
    if (count === undefined) throw new Error(`Could not read the ${label} count from "${normalized}"`);
    return Number(count);
  }

  private monthNumber(month: string): string {
    const number = new Date(`${month} 1, 2000`).getMonth() + 1;
    return String(number).padStart(2, "0");
  }
}
