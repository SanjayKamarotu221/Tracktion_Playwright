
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
  readonly myTicketsMenuItem = this.page.getByRole("menuitem", { name: "My Tickets", exact: true });
  readonly submitTicketMenuItem = this.page.getByRole("menuitem", { name: "Submit a Ticket", exact: true });
  readonly logoutMenuItem = this.page.getByRole("menuitem", {name: "Logout",});
  readonly submitTicketDialog = this.page.getByRole("dialog", { name: "Submit a Ticket", exact: true });
  readonly ticketSubjectInput = this.submitTicketDialog.getByRole("textbox", { name: "Subject *", exact: true });
  readonly ticketCategorySelect = this.submitTicketDialog.getByRole("combobox", { name: "Category *", exact: true });
  readonly ticketPrioritySelect = this.submitTicketDialog.getByRole("combobox", { name: "Priority *", exact: true });
  readonly ticketDescriptionInput = this.submitTicketDialog.getByRole("textbox", { name: /^Description/ });
  readonly submitTicketButton = this.submitTicketDialog.getByRole("button", { name: "Submit Ticket", exact: true });
  readonly ticketSubmittedHeading = this.submitTicketDialog.getByText("Ticket submitted", { exact: true });
  readonly ticketSubmittedDetails = this.submitTicketDialog.getByText(/Your ticket TKT-\d+ has been sent to the Super Admin/);
  readonly ticketDoneButton = this.submitTicketDialog.getByRole("button", { name: "Done", exact: true });
  readonly myTicketsHeading = this.page.getByRole("heading", { name: "My Tickets", exact: true });
  readonly myTicketsTable = this.page.getByRole("table", { name: "Your tickets", exact: true });
  readonly myTicketsSearch = this.page.getByRole("textbox", { name: /^Search your tickets by subject or number/ });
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
  readonly VerifyFilterPopUp =this.page.getByRole('button',{name : 'Close filters', exact: true});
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

  async openMyTickets() {
    await this.accountMenu.click();
    await expect(this.myTicketsMenuItem).toBeVisible();
    await this.myTicketsMenuItem.click();
    await expect(this.myTicketsHeading).toBeVisible();
  }

  async submitTicket(subject: string, description: string) {
    await this.accountMenu.click();
    await expect(this.submitTicketMenuItem).toBeVisible();
    await this.submitTicketMenuItem.click();

    await expect(this.submitTicketDialog).toBeVisible();
    await this.ticketSubjectInput.fill(subject);
    await this.ticketCategorySelect.selectOption({ label: "Other" });
    await this.ticketPrioritySelect.selectOption({ label: "Medium" });
    await this.ticketDescriptionInput.fill(description);
    await expect(this.submitTicketButton).toBeEnabled();
    await this.submitTicketButton.click();

    await expect(this.ticketSubmittedHeading).toBeVisible({ timeout: 15_000 });
    await expect(this.ticketSubmittedDetails).toBeVisible();
    const details = await this.ticketSubmittedDetails.innerText();
    const ticketId = details.match(/TKT-\d+/)?.[0];
    if (!ticketId) {
      throw new Error("Ticket submission success did not include a ticket ID");
    }

    await this.ticketDoneButton.click();
    await expect(this.submitTicketDialog).toBeHidden();
    return ticketId;
  }

  /** Opens Submit a Ticket and checks that its dropdowns default to "Select". */
  async verifyTicketFormDefaults() {
    await this.accountMenu.click();
    await this.submitTicketMenuItem.click();
    await expect(this.submitTicketDialog).toBeVisible();

    await expect.soft(this.ticketCategorySelect.locator("option:checked"), "Ticket Category default").toHaveText("Select");
    await expect.soft(this.ticketPrioritySelect.locator("option:checked"), "Ticket Priority default").toHaveText("Select");
  }

  async verifyTicketCreated(_subject: string, ticketId: string) {
    await this.openMyTickets();

    const ticket = this.myTicketsTable.getByRole("cell", { name: ticketId, exact: true });
    const noMatchingTickets = this.page.getByText(/No tickets match/);

    await expect.poll(async () => {
      await this.page.reload();
      await expect(this.myTicketsHeading).toBeVisible();
      await this.myTicketsSearch.fill(ticketId);
      await expect(ticket.or(noMatchingTickets)).toBeVisible({ timeout: 5_000 });
      return ticket.isVisible();
    }, {
      message: `${ticketId} should appear in My Tickets after submission`,
      timeout: 30_000,
      intervals: [1_000, 2_000, 3_000, 5_000],
    }).toBe(true);
  }

  async verifyandclickingNewActionItem() {
    await this.openNewActionItem();
  }

  async searchActionItem(title: string) {
    await this.searchInput.fill(title);
  }

  /** Creates an individually assigned item (Low, no end date) and returns its key and title. */
  async createOwnIndividualItem(title: string, assigneeName: string) {
    await this.openNewActionItem();
    const dialog = this.page.getByRole("dialog", { name: "New Action Item" });
    await dialog.getByRole("textbox", { name: "Title *" }).fill(title);
    await dialog.getByRole("button", { name: "Individual", exact: true }).click();
    await dialog.getByRole("combobox", { name: "Select", exact: true }).fill(assigneeName);
    await dialog.getByRole("option", { name: `${assigneeName} (Employee)`, exact: true }).click();
    await dialog.getByRole("combobox", { name: "Priority *" }).selectOption({ label: "Low" });
    await dialog.getByRole("radio", { name: "No end date" }).check();
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    const row = this.itemRows.filter({
      has: this.page.getByRole("button", { name: title, exact: true }),
    });
    await expect(async () => {
      await this.page.reload();
      await this.searchActionItem(title);
      await expect(row).toBeVisible({ timeout: 2_000 });
    }, "record not listed after 30 s and several refreshes").toPass({ timeout: 30_000, intervals: [2_000] });

    const key = (await row.getByRole("button", { name: /^TRAC-\d+$/ }).innerText()).trim();
    return { key, title };
  }

  async openNewActionItem() {
    await expect(this.clickonnewactionbutton).toBeVisible();
    await this.clickonnewactionbutton.click();
  }

  async verifyCreatedActionItem(
    title: string,
    priority: string,
    dueDate: string,
    assigneeName: string,
  ) {
    await this.searchInput.fill(title);
    const row = this.itemRows.filter({
      has: this.page.getByRole("button", { name: title, exact: true }),
    });

    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row.getByRole("combobox")).toHaveValue("PENDING");
    await expect(await this.rowCell(row, "Priority")).toHaveText(priority);
    await expect(await this.rowCell(row, "Due Date")).toHaveText(dueDate);
    await expect(await this.rowCell(row, "Assigned To")).toContainText(assigneeName);
  }

  /** Home page of a plain Employee. An Employee who leads a project gets the dashboard instead. */
  async verifyMyItemsLoaded() {
    await expect(this.page).toHaveURL(/\/my-items/);
    await expect(this.main.getByRole("heading", { name: "My Action Items", exact: true })).toBeVisible();
    await expect(this.main.getByText(/^\d+ items?$/)).toBeVisible({ timeout: 20_000 });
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


  // ---------- Edit Action Item ----------

  private editItemDialog(key: string): Locator {
    return this.page.getByRole("dialog", { name: `Edit Action Item ${key}`, exact: true });
  }

  private editAssigneeSelect(key: string): Locator {
    return this.editItemDialog(key).getByRole("combobox", { name: "Assign To *", exact: true });
  }

  async openDashboard() {
    await this.navigate("/dashboard");
    await this.verifyDashboardLoaded();
  }

  async findAutomationItemNotAssignedTo(assigneeName: string): Promise<{ key: string; title: string }> {
    const title = /^Tracktion QA action item \d+$/;
    const row = this.itemRows
      .filter({ has: this.page.getByRole("button", { name: title }) })
      .filter({ hasNot: this.page.getByRole("cell", { name: assigneeName, exact: true }) })
      .first();
    await expect(row, "an automation-created action item should be listed").toBeVisible({ timeout: 15_000 });
    return {
      key: (await row.getByRole("button", { name: /^TRAC-\d+$/ }).innerText()).trim(),
      title: (await row.getByRole("button", { name: title }).innerText()).trim(),
    };
  }

  async openItemDetails(key: string, title: string) {
    await this.searchInput.fill(key);
    const row = this.actionItemRow(key);
    await expect(row, `${key} should be found by search`).toBeVisible({ timeout: 15_000 });
    await row.getByRole("button", { name: title, exact: true }).click();
    await expect(this.editItemDialog(key)).toBeVisible();
  }

  /** Selected assignee as shown in the dialog, e.g. "Name (Role)". */
  private async assigneeText(key: string): Promise<string> {
    return this.editAssigneeSelect(key).evaluate((el) =>
      (el instanceof HTMLInputElement ? el.value : el.textContent ?? "").trim(),
    );
  }

  async readItemAssignee(key: string): Promise<string> {
    await expect.poll(() => this.assigneeText(key)).toMatch(/\(.+\)$/);
    return this.assigneeText(key);
  }

  private assigneePattern(name: string): RegExp {
    return new RegExp(`^${escapeRegex(name)} \\([^)]+\\)$`);
  }

  async changeItemAssignee(key: string, assigneeName: string) {
    await this.editAssigneeSelect(key).click();
    await this.page.getByRole("option", { name: this.assigneePattern(assigneeName) }).click();
    await this.verifyItemDetailsAssignee(key, assigneeName);
    await this.editItemDialog(key).getByRole("button", { name: "Save Changes", exact: true }).click();
    await expect(this.editItemDialog(key)).toBeHidden({ timeout: 15_000 });
  }

  async verifyItemDetailsAssignee(key: string, assigneeName: string) {
    await expect.poll(() => this.assigneeText(key)).toMatch(this.assigneePattern(assigneeName));
  }

  async verifyItemRowAssignee(key: string, assigneeName: string) {
    await this.searchInput.fill(key);
    const row = this.actionItemRow(key);
    await expect(row, `${key} should still be listed after reassignment`).toBeVisible({ timeout: 15_000 });
    await expect(await this.rowCell(row, "Assigned To")).toContainText(assigneeName);
  }

  /** Puts the original "Name (Role)" assignee back, starting from any state. */
  async restoreItemAssignee(key: string, title: string, originalAssignee: string) {
    const name = originalAssignee.replace(/\s*\([^)]+\)$/, "");
    await this.openDashboard();
    await this.openItemDetails(key, title);
    if ((await this.readItemAssignee(key)) !== originalAssignee) {
      await this.changeItemAssignee(key, name);
      await this.openDashboard();
      await this.openItemDetails(key, title);
    }
    await this.verifyItemDetailsAssignee(key, name);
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

  /** Opens My Profile and checks the organization role and the Lead project role. */
  async verifyProfileRoles(displayName: string, organizationRole: string, leadProject: string) {
    await this.accountMenu.click();
    await this.page.getByRole("menuitem", { name: "My Profile", exact: true }).click();

    const dialog = this.page.getByRole("dialog", { name: displayName, exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('dt:text-is("Organization role") + dd')).toHaveText(organizationRole);
    // Projects with the same role share one label: "Lead · Project A, Project B".
    const escapedProject = leadProject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await expect(dialog.locator('dt:text-is("Project roles") + dd')).toContainText(new RegExp(`Lead · [^·]*${escapedProject}`));

    await dialog.getByRole("button", { name: "Close" }).first().click();
    await expect(dialog).toBeHidden();
  }

  


}
