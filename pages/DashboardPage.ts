
import { Locator, expect } from "@playwright/test";
import { BasePage } from "./BasePage";

export type DashboardFilter =
  | "Status"
  | "Priority"
  | "Assignee"
  | "Project"
  | "Group";

export type StatusTile =
  | "Total"
  | "Pending"
  | "In Progress"
  | "Completed"
  | "Blocked";

export type AssignmentSection =
  | "Individual assignments"
  | "Group assignments";

/** Option label the Project filter uses for items without a project. */
export const NO_PROJECT_OPTION = "No project";

const escapeRegex = (s: string) =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export class DashboardPage extends BasePage {
  
  // ---------- Locators ----------

  readonly accountMenu = this.page.getByRole("button", {name: "Account menu",});
  readonly logoutMenuItem = this.page.getByRole("menuitem", {name: "Logout",});
  readonly clickonnewactionbutton = this.page.getByRole("button", {name: "+ New Action Item",});
  // Filters panel
  readonly filtersButton = this.page.getByRole("button", {name: "Filters",exact: true,});
  readonly filtersDoneButton = this.page.getByRole("button", {name: "Done",exact: true,});
  readonly clearFiltersButton = this.page.getByRole("button", {name: "Clear filters",exact: true,});
  // Summary + list
  readonly main = this.page.getByRole("main");
  readonly itemsCountLabel = this.main.getByText(/^\d+ items?$/);
  readonly itemsTable = this.page.getByRole("table", {name: "Action items", });
  // ---------- Bulk Update Locators ----------
  readonly searchInput = this.page.getByRole("textbox", {name: /^Search action items by title or ID/,});
  readonly bulkUpdateButton = this.main.getByRole("button", {name: /^Bulk Update/,});
  readonly bulkUpdateDialog = this.page.getByRole("dialog", {name: "Bulk Update",});
  readonly bulkUpdateStatus = this.bulkUpdateDialog.getByRole("combobox", {name: "Status",});
  readonly bulkUpdatePriority = this.bulkUpdateDialog.getByRole("combobox", {name: "Priority",});
  /** Text field in DD-MM-YYYY format. */
  readonly bulkUpdateDueDate = this.bulkUpdateDialog.getByRole("textbox", {name: "Due Date",});
  readonly submitBulkUpdateButton = this.bulkUpdateDialog.getByRole("button", {name: /^Update \d+ items?$/,});
  readonly VerifyPendingStatus =this.page.locator("(//div[@role='rowgroup']//div[@role='row']//select)[1]");
  readonly Filterbutton =this.page.getByLabel('Filters');
  readonly VerifyFilterPopUp =this.page.getByRole('heading',{name : 'Filters'});
  readonly ProjectFilter =this.page.getByRole('combobox',{name:'Project'});
  readonly GroupFilter =this.page.getByRole('combobox',{name:'Group'});
  readonly FiltersDonebutton =this.page.getByRole('button',{name : 'Done'});
  readonly TotalItems=this.page.locator("(//button[@aria-pressed='true']//p)[2]");
 

  /** "All" / "Assigned to me" / "I assigned" toggle above the tiles. */
  scopeButton(scope: "All" | "Assigned to me" | "I assigned"): Locator {
    return this.main.getByRole("button", { name: scope, exact: true });
  }

  /** Data rows (not the header) of the Individual assignments table. */
  readonly itemRows = this.itemsTable
    .getByRole("row")
    .filter({ has: this.page.getByRole("cell") });

  /** Table row of one action item, found by its unique key (e.g. TRAC-1762). */
  actionItemRow(key: string): Locator {
    return this.itemRows.filter({
      has: this.page.getByRole("button", { name: key, exact: true }),
    });
  }

  /** Project names shown on group-assignment cards. */
  readonly groupCardProjects = this.main.locator(
    'span[title]:has(> span:text-is("Project:"))',
  );

  /** Select-all checkbox per group-assignment card. */
  readonly groupCardCheckboxes = this.main.getByRole("checkbox", {
    name: /^Select all \d+ items? in /,
  });

  filterSelect(filter: DashboardFilter): Locator {
    return this.page
      .locator("label", {
        hasText: new RegExp(`^${escapeRegex(filter)}$`),
      })
      .locator("xpath=following-sibling::select");
  }

  statusTile(name: StatusTile): Locator {
    return this.main.getByRole("button", {
      name: new RegExp(`^${escapeRegex(name)} \\d+`),
    });
  }

  sectionTile(name: AssignmentSection): Locator {return this.main.getByRole("button", {name: new RegExp(`^${escapeRegex(name)} \\d+`),});
  }

  // ---------- Actions ----------

  async logout() {
    await this.accountMenu.click();
    await this.logoutMenuItem.click();
  }

  async verifyandclickingNewActionItem() {
    await expect(this.clickonnewactionbutton).toBeVisible();
    await this.clickonnewactionbutton.click();
  }

  async verifyDashboardLoaded() {
    await expect(this.page).toHaveURL(/\/dashboard/);

    const loadError = this.main.getByText(
      /^Failed to load action items/,
    );

    await expect(this.itemsCountLabel.or(loadError)).toBeVisible({
      timeout: 20_000,
    });

    if (await loadError.isVisible()) {
      throw new Error(
        `Dashboard did not load (app error): ${await loadError.innerText()}`,
      );
    }

    await expect(this.statusTile("Total")).toBeVisible();
  }

  async openFilters() {
    if (
      (await this.filtersButton.getAttribute("aria-pressed")) !== "true"
    ) {
      await this.filtersButton.click();
    }

    await expect(this.filtersDoneButton).toBeVisible();
  }

  /** Opens Filters, resets filters, selects one option and clicks Done. */
  async applySingleFilter(
    filter: DashboardFilter,
    option: string,
  ) {
    await this.openFilters();
    await this.clearFiltersButton.click();

    const select = this.filterSelect(filter);

    await expect
      .poll(
        async () =>
          (await select.locator("option").allTextContents()).map((o) =>
            o.trim(),
          ),
        {
          message: `"${option}" should be offered in the ${filter} filter`,
          timeout: 10_000,
        },
      )
      .toContain(option);

    await select.selectOption({ label: option });

    await expect(select.locator("option:checked")).toHaveText(option);

    await this.filtersDoneButton.click();

    await expect(this.filtersDoneButton).toBeHidden();
  }

  async showSection(section: AssignmentSection) {
    const tile = this.sectionTile(section);

    if ((await tile.getAttribute("aria-pressed")) !== "true") {
      await tile.click();
    }

    await expect(tile).toHaveAttribute("aria-pressed", "true");
  }

  // ---------- Bulk Update Actions ----------

  /**
   * Switches the list to "I assigned". Bulk Update only accepts items inside the
   * user's scope; others fail with "One or more items are outside your scope".
   */
  async showItemsIAssigned() {
    const button = this.scopeButton("I assigned");
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }

  /**
   * Ticks the first `count` rows of the Individual assignments table and returns
   * their keys (titles are not unique, keys are).
   */
  async selectActionItems(count: number): Promise<string[]> {
    await expect
      .poll(() => this.itemRows.count(), {
        message: `at least ${count} action items should be listed`,
      })
      .toBeGreaterThanOrEqual(count);

    const keys: string[] = [];
    for (let i = 0; i < count; i++) {
      const row = this.itemRows.nth(i);
      const key = (
        await row.getByRole("button", { name: /^TRAC-\d+$/ }).innerText()
      ).trim();
      await row.getByRole("checkbox").check();
      keys.push(key);
    }

    await expect(this.bulkUpdateButton).toHaveText(`Bulk Update (${count})`);
    return keys;
  }

  async openBulkUpdate() {
    await this.bulkUpdateButton.click();

    await expect(this.bulkUpdateDialog).toBeVisible();
    await expect(this.bulkUpdateStatus).toBeVisible();
    await expect(this.bulkUpdatePriority).toBeVisible();
    await expect(this.bulkUpdateDueDate).toBeVisible();
  }

  /** Applies the changes; fails with the dialog's own message if the app rejects them. */
  async updateSelectedActionItems(
    status: string,
    priority: string,
    dueDate: string,
  ) {
    await this.bulkUpdateStatus.selectOption({ label: status });
    await this.bulkUpdatePriority.selectOption({ label: priority });
    await this.bulkUpdateDueDate.fill(dueDate);
    await expect(this.bulkUpdateDueDate).toHaveValue(dueDate);

    await expect(this.submitBulkUpdateButton).toBeEnabled();
    await this.submitBulkUpdateButton.click();

    try {
      await expect(this.bulkUpdateDialog).toBeHidden({ timeout: 10_000 });
    } catch {
      const text = (await this.bulkUpdateDialog.innerText()).replace(/\s+/g, " ");
      throw new Error(`Bulk Update dialog did not close. Dialog says: ${text}`);
    }
  }

  // ---------- Bulk Update Verification ----------

  /** Text of a row's cell under the given column header. */
  private async rowCell(row: Locator, header: string): Promise<Locator> {
    const headers = (
      await this.itemsTable.getByRole("columnheader").allTextContents()
    ).map((h) => h.trim().toLowerCase());
    const index = headers.indexOf(header.toLowerCase());
    if (index < 0) throw new Error(`No "${header}" column in: ${headers.join(", ")}`);
    return row.getByRole("cell").nth(index);
  }

  /**
   * Finds the item by key through the header search (updated items may move
   * to another page) and checks its status, priority and due date.
   */
  async verifyBulkUpdatedActionItem(
    key: string,
    statusValue: string,
    priority: string,
    dueDate: string,
    screenshotName?: string,
  ) {
    await this.searchInput.fill(key);
    const row = this.actionItemRow(key);
    await expect(row).toBeVisible({ timeout: 15_000 });

    await expect(row.getByRole("combobox")).toHaveValue(statusValue);
    await expect(await this.rowCell(row, "Priority")).toHaveText(priority);
    await expect(await this.rowCell(row, "Due Date")).toHaveText(dueDate);

    if (screenshotName) await this.captureScreenshot(screenshotName);
    await this.searchInput.clear();
  }

  async verifyBulkUpdatedActionItems(
    keys: string[],
    statusValue: string,
    priority: string,
    dueDate: string,
  ) {
    for (const key of keys) {
      await this.verifyBulkUpdatedActionItem(key, statusValue, priority, dueDate);
    }
  }

  // ---------- Readers ----------

  private async firstNumber(locator: Locator): Promise<number> {
    const text = await locator.innerText();

    const match = text.match(/\d+/);

    if (!match) {
      throw new Error(`No number found in: ${text}`);
    }

    return Number(match[0]);
  }

  async statusCount(name: StatusTile): Promise<number> {
    return this.firstNumber(this.statusTile(name));
  }

  async sectionCount(
    name: AssignmentSection,
  ): Promise<number> {
    return this.firstNumber(this.sectionTile(name));
  }

  async itemsCount(): Promise<number> {
    return this.firstNumber(this.itemsCountLabel);
  }

  /** Rows per page of the visible list. */
  async pageSize(): Promise<number> {
    const perPage = this.main.getByRole("combobox", {
      name: "Records per page",
    });

    return (await perPage.isVisible())
      ? Number(await perPage.inputValue())
      : 10;
  }

  /** Project column values of visible individual assignment rows. */
  async visibleRowProjects(): Promise<string[]> {
    if (!(await this.itemsTable.isVisible())) {
      return [];
    }

    const headers = (
      await this.itemsTable
        .getByRole("columnheader")
        .allTextContents()
    ).map((h) => h.trim().toLowerCase());

    const projectIndex = headers.indexOf("project");

    if (projectIndex < 0) {
      throw new Error(
        `No Project column in: ${headers.join(", ")}`,
      );
    }

    const rows = this.itemsTable
      .getByRole("row")
      .filter({ has: this.page.getByRole("cell") });

    const values: string[] = [];

    for (let i = 0; i < (await rows.count()); i++) {
      values.push(
        (
          await rows
            .nth(i)
            .getByRole("cell")
            .nth(projectIndex)
            .innerText()
        ).trim(),
      );
    }

    return values;
  }

  /** Project names on visible group-assignment cards. */
  async visibleGroupCardProjects(): Promise<string[]> {
    return (
      await this.groupCardProjects.evaluateAll((els) =>
        els.map((e) => e.getAttribute("title") ?? ""),
      )
    ).map((t) => t.trim());
  }

  /** Group names on visible group-assignment cards. */
  async visibleGroupCardGroups(): Promise<string[]> {
    const labels = await this.groupCardCheckboxes.evaluateAll((els) =>
      els.map((e) => e.getAttribute("aria-label") ?? ""),
    );

    return labels.map((l) =>
      l.replace(/^Select all \d+ items? in /, "").trim(),
    );
  }

  // ---------- Verifications ----------

  /**
   * Summary tiles must agree:
   * Total = Pending + In Progress + Completed + Blocked
   * Total = Individual + Group assignments
   * Total = "N items"
   */
  async verifySummaryConsistent(): Promise<number> {
    const total = await this.statusCount("Total");

    const byStatus =
      (await this.statusCount("Pending")) +
      (await this.statusCount("In Progress")) +
      (await this.statusCount("Completed")) +
      (await this.statusCount("Blocked"));

    const bySection =
      (await this.sectionCount("Individual assignments")) +
      (await this.sectionCount("Group assignments"));

    expect(
      byStatus,
      "Pending + In Progress + Completed + Blocked = Total",
    ).toBe(total);

    expect(
      await this.itemsCount(),
      '"N items" label = Total',
    ).toBe(total);

    expect(
      bySection,
      "Individual + Group assignments = Total",
    ).toBe(total);

    return total;
  }


  async verifyPendingStatusForCreatedActionIteam(){

    await this.page.waitForTimeout(2000);
    await expect(this.VerifyPendingStatus).toHaveValue('PENDING');

  }

  async ClickOnfiltersbutton(){

    await this.Filterbutton.click();
    await expect(this.VerifyFilterPopUp).toBeVisible();

  }


  async ProjectFilterVerification(){

    await this.ProjectFilter.selectOption('Testing edit');

    await this.FiltersDonebutton.click();

  }

  


}
