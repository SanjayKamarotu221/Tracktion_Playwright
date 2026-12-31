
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

  readonly accountMenu = this.page.getByRole("button", {name: "Account menu", exact: true });
  readonly myTicketsMenuItem = this.page.getByRole("menuitem", { name: "My Tickets", exact: true });
  readonly submitTicketMenuItem = this.page.getByRole("menuitem", { name: "Submit a Ticket", exact: true });
  readonly logoutMenuItem = this.page.getByRole("menuitem", {name: "Logout", exact: true });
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
  readonly clickonnewactionbutton = this.page.getByRole("button", {name: "+ New Action Item", exact: true });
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

  async deleteOwnActionItem(title: string) {
    if (!/^AUTO TC-SMO-(?:016|017) \d{9,}$/.test(title)) {
      throw new Error(`"${title}" was not created by TC-SMO-016/017 and is never deleted`);
    }

    await this.openDashboard();
    const row = this.titledRow(title);
    const noMatch = this.page.getByText("No individual assignments match the current filters.", { exact: true }).first();
    await this.searchInput.fill(title);
    await expect(row.or(noMatch)).toBeVisible({ timeout: 15_000 });
    if (await noMatch.isVisible()) return;

    const moreActions = row.getByRole("button", { name: "More actions", exact: true });
    await moreActions.hover();
    await moreActions.press("Enter");
    const deleteAction = this.page.getByRole("menuitem", { name: "Delete", exact: true });
    await expect(deleteAction).toBeVisible();
    await deleteAction.click();
    const confirmation = this.page.getByRole("dialog", { name: "Delete action item", exact: true });
    await expect(confirmation).toContainText(`Delete "${title}"?`);
    // The dialog closes before the server has deleted the item, and leaving the page then can cancel the delete
    const [deleted] = await Promise.all([
      this.page.waitForResponse(
        (response) => response.request().method() === "DELETE" && response.url().includes("/api/action-items/")
      ),
      confirmation.getByRole("button", { name: "Delete", exact: true }).click(),
    ]);
    expect(deleted.ok(), `deleting "${title}" (HTTP ${deleted.status()})`).toBe(true);
    await expect(confirmation).toBeHidden();

    await this.openDashboard();
    await this.searchInput.fill(title);
    await expect(noMatch).toBeVisible();
  }

  /** Creates an individually assigned item (Low, no end date) and returns its key and title. */
  async createOwnIndividualItem(title: string, assigneeName: string, assigneeRole = "Employee") {
    await this.openNewActionItem();
    const dialog = this.page.getByRole("dialog", { name: "New Action Item" });
    await dialog.getByRole("textbox", { name: "Title *" }).fill(title);
    await dialog.getByRole("button", { name: "Individual", exact: true }).click();
    await dialog.getByRole("combobox", { name: "Select", exact: true }).fill(assigneeName);
    await dialog.getByRole("option", { name: `${assigneeName} (${assigneeRole})`, exact: true }).click();
    await dialog.getByRole("combobox", { name: "Priority *" }).selectOption({ label: "Low" });
    await dialog.getByRole("radio", { name: "No end date", exact: true }).check();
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

    await dialog.getByRole("button", { name: "Close", exact: true }).first().click();
    await expect(dialog).toBeHidden();
  }

  // ---------- Clear filters ----------

  /** Counts of the freshly shown view, read once the data has loaded and the tiles agree. */
  private async loadedSummary() {
    await expect
      .poll(() => this.statusCount("Total"), { message: "action items should be loaded", timeout: 20_000 })
      .toBeGreaterThan(0);
    await expect(async () => {
      await this.verifySummaryConsistent();
    }).toPass({ timeout: 15_000 });

    return {
      total: await this.statusCount("Total"),
      pending: await this.statusCount("Pending"),
      inProgress: await this.statusCount("In Progress"),
      completed: await this.statusCount("Completed"),
      blocked: await this.statusCount("Blocked"),
      individual: await this.sectionCount("Individual assignments"),
      group: await this.sectionCount("Group assignments"),
      itemsLabel: await this.itemsCount(),
    };
  }

  private async selectedFilterValues(): Promise<Record<DashboardFilter, string>> {
    const read = async (filter: DashboardFilter) =>
      (await this.filterSelect(filter).locator("option:checked").innerText()).trim();

    return {
      Status: await read("Status"),
      Priority: await read("Priority"),
      Assignee: await read("Assignee"),
      Project: await read("Project"),
      Group: await read("Group"),
    };
  }

  private async verifyFiltersAtDefaults(defaults: Record<DashboardFilter, string>) {
    for (const [filter, value] of Object.entries(defaults)) {
      await expect(
        this.filterSelect(filter as DashboardFilter).locator("option:checked"),
        `${filter} filter after Clear filters`,
      ).toHaveText(value);
    }
    await expect(this.page.getByRole("button", { name: "Any", exact: true })).toBeVisible();
  }

  /**
   * Applies the filters, clicks Clear filters and checks that filters and counts are back.
   * Other people add items meanwhile: the flow is repeated only when the unfiltered data changed.
   */
  async verifyClearFiltersResetsResults(filters: { filter: DashboardFilter; option: string }[]) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      await this.openDashboard();
      const before = await this.loadedSummary();

      await this.openFilters();
      const defaults = await this.selectedFilterValues();
      expect(defaults.Status, "Status filter default").toBe("All");

      for (const { filter, option } of filters) {
        await this.filterSelect(filter).selectOption({ label: option });
        await expect(this.filterSelect(filter).locator("option:checked")).toHaveText(option);
      }
      await expect
        .poll(() => this.statusCount("Total"), { message: "the filters should narrow the results" })
        .toBeLessThan(before.total);
      const filteredTotal = await this.statusCount("Total");

      await this.clearFiltersButton.click();
      await this.verifyFiltersAtDefaults(defaults);
      await expect
        .poll(() => this.statusCount("Total"), { message: "Clear filters should bring the hidden items back" })
        .toBeGreaterThan(filteredTotal);

      await this.filtersDoneButton.click();
      await expect(this.filtersDoneButton).toBeHidden();
      const cleared = await this.loadedSummary();

      await this.openFilters();
      await this.verifyFiltersAtDefaults(defaults);
      await this.filtersDoneButton.click();
      await expect(this.filtersDoneButton).toBeHidden();
      await this.captureScreenshot("filters-cleared");

      await this.openDashboard();
      const after = await this.loadedSummary();

      if (JSON.stringify(before) === JSON.stringify(after)) {
        expect(cleared, "counts after Clear filters = counts of the unfiltered view").toEqual(after);
        return;
      }
    }
    throw new Error("The unfiltered action item counts changed during all 3 attempts, so they could not be compared");
  }

  // ---------- Checklist ----------

  readonly checklistDialog = this.page.getByRole("dialog", { name: "Checklist", exact: true });
  readonly newSubTaskInput = this.checklistDialog.getByRole("textbox", { name: "Add a sub-task…", exact: true });
  readonly addSubTaskButton = this.checklistDialog.getByRole("button", { name: "Add", exact: true });
  readonly supportingLinksDialog = this.page.getByRole("dialog", { name: "Links", exact: true });
  readonly supportingLinkLabelInput = this.supportingLinksDialog.getByRole("textbox", {
    name: "Label (e.g. Design assets)",
    exact: true,
  });
  readonly supportingLinkTypeSelect = this.supportingLinksDialog.getByRole("combobox");
  readonly supportingLinkUrlInput = this.supportingLinksDialog.getByRole("textbox", { name: "https://…", exact: true });
  /** The field of an item in edit mode has no accessible name and no placeholder. */
  readonly editSubTaskInput = this.checklistDialog.getByRole("textbox").and(this.page.locator(":not([placeholder])"));

  private supportingLinksButton(title: string): Locator {
    // The Links action has no accessible name; scope it to the observed chain icon in this row.
    return this.titledRow(title)
      .getByRole("button")
      .filter({ has: this.page.locator('svg path[d^="M10 13a5 5 0 0 0 7.54"]') });
  }

  private checklistText(text: string): Locator {
    return this.checklistDialog.getByText(text, { exact: true });
  }

  async openSupportingLinks(title: string) {
    await this.findRecord({
      search: this.searchInput,
      text: title,
      record: this.titledRow(title),
    });
    await this.supportingLinksButton(title).click();
    await expect(this.supportingLinksDialog).toBeVisible();
    await expect(this.supportingLinksDialog.getByText(title, { exact: true })).toBeVisible();
    await expect(this.supportingLinksDialog.getByText(/Loading/)).toBeHidden({ timeout: 15_000 });
  }

  async addSupportingLink(label: string, url: string) {
    await this.supportingLinkLabelInput.fill(label);
    await this.supportingLinkTypeSelect.selectOption({ label: "Other" });
    await this.supportingLinkUrlInput.fill(url);
    const addButton = this.supportingLinksDialog.getByRole("button", { name: "Add", exact: true });
    await expect(addButton).toBeEnabled();
    await addButton.click();

    const link = this.supportingLinksDialog.getByRole("link", { name: label, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", url);
  }

  async verifySupportingLinkSaved(title: string, label: string, url: string) {
    await this.page.reload();
    await this.verifyDashboardLoaded();
    await this.openSupportingLinks(title);
    const link = this.supportingLinksDialog.getByRole("link", { name: label, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", url);
  }

  async closeSupportingLinks() {
    await this.supportingLinksDialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(this.supportingLinksDialog).toBeHidden();
  }

  /** buttonName is "Checklist" for an empty list, otherwise the progress shown in the row, e.g. "0/1". */
  async openChecklist(title: string, buttonName: string) {
    await this.searchActionItem(title);
    const row = this.itemRows.filter({
      has: this.page.getByRole("button", { name: title, exact: true }),
    });
    await row.getByRole("button", { name: buttonName, exact: true }).click();
    await expect(this.checklistDialog).toBeVisible();
    await expect(this.checklistText(title)).toBeVisible();
  }

  async addChecklistItem(text: string, progress: string) {
    await this.newSubTaskInput.fill(text);
    await this.addSubTaskButton.click();
    await expect(this.checklistText(text)).toBeVisible();
    await expect(this.checklistText(`${progress} done`)).toBeVisible();
  }

  async setChecklistItemCompleted(text: string, completed: boolean) {
    // The name says what a click will do, so it changes with the state: "complete" when open, "incomplete" when done.
    const checkbox = (action: "complete" | "incomplete") =>
      this.checklistDialog.getByRole("checkbox", { name: `Mark "${text}" ${action}`, exact: true });

    // Not check()/uncheck(): the box changes only after the server has saved it, and those need it to change at once.
    await checkbox(completed ? "complete" : "incomplete").click();
    await expect(checkbox(completed ? "incomplete" : "complete")).toBeChecked({ checked: completed });
  }

  async verifyChecklistDialogProgress(progress: string) {
    await expect(this.checklistText(`${progress} done`)).toBeVisible();
  }

  async verifyChecklistRowProgress(title: string, progress: string) {
    await expect(this.titledRow(title).getByRole("button", { name: progress, exact: true })).toBeVisible();
  }

  async editChecklistItem(oldText: string, newText: string) {
    await this.checklistDialog.getByRole("button", { name: `Edit "${oldText}"`, exact: true }).click();
    await expect(this.editSubTaskInput).toHaveValue(oldText);
    await this.editSubTaskInput.fill(newText);
    await this.editSubTaskInput.press("Enter");
    await expect(this.editSubTaskInput).toBeHidden();
    await expect(this.checklistText(newText)).toBeVisible();
    await expect(this.checklistText(oldText)).toBeHidden();
  }

  async deleteChecklistItem(text: string, progress: string) {
    await this.checklistDialog.getByRole("button", { name: `Delete "${text}"`, exact: true }).click();
    await expect(this.checklistText(text)).toBeHidden();
    await expect(this.checklistText(`${progress} done`)).toBeVisible();
  }

  async closeChecklist() {
    await this.checklistDialog.getByRole("button", { name: "Close", exact: true }).first().click();
    await expect(this.checklistDialog).toBeHidden();
  }

  /** Reloads and checks the checklist as the server returns it. */
  async verifyChecklistSaved(title: string, progress: string, present: string[], absent: string[]) {
    await expect(async () => {
      await this.page.reload();
      await this.openChecklist(title, progress);
      await expect(this.checklistText(`${progress} done`)).toBeVisible({ timeout: 4_000 });
      for (const text of present) {
        await expect(this.checklistText(text)).toBeVisible({ timeout: 4_000 });
      }
      for (const text of absent) {
        await expect(this.checklistText(text)).toHaveCount(0, { timeout: 4_000 });
      }
    }, "saved checklist not shown after 30 s and several refreshes").toPass({ timeout: 30_000, intervals: [2_000] });
    await this.captureScreenshot("checklist-after-edit-and-delete");
  }

  // ---------- Group assignment in New Action Item ----------

  readonly newActionItemDialog = this.page.getByRole("dialog", { name: "New Action Item", exact: true });

  /** Opens the Group dropdown and selects the largest group that has 2 to 8 members. */
  async selectGroupWithUpToEightMembers(): Promise<{ label: string; name: string; count: number }> {
    await this.openNewActionItem();
    await this.newActionItemDialog.getByRole("button", { name: "Group", exact: true }).click();
    await this.newActionItemDialog.getByRole("combobox", { name: "Select", exact: true }).click();

    const options = this.page.getByRole("option", { name: /\(\d+ members?\)$/ });
    await expect(options.first(), "groups with member counts should be offered").toBeVisible({ timeout: 15_000 });
    const groups = (await options.allInnerTexts())
      .map((text) => text.replace(/\s+/g, " ").trim())
      .map((label) => {
        const match = label.match(/^(.*) \((\d+) members?\)$/);
        return { label, name: match?.[1] ?? "", count: Number(match?.[2] ?? 0) };
      })
      .filter((group) => group.count >= 2 && group.count <= 8)
      .sort((a, b) => b.count - a.count);
    expect(groups.length, "test data: a group with 2 to 8 members is needed").toBeGreaterThan(0);

    const group = groups[0];
    await this.page.getByRole("option", { name: group.label, exact: true }).click();
    return group;
  }

  async verifySelectedGroupShown(group: { label: string; name: string }) {
    await expect
      .poll(
        () =>
          this.newActionItemDialog
            .getByRole("combobox")
            .evaluateAll((els) =>
              els.map((el) => (el instanceof HTMLInputElement ? el.value : el.textContent ?? "").trim()),
            ),
        { message: "the dropdown should show the selected group name and member count" },
      )
      .toContain(group.label);
  }

  /** Opens the member popup of the selected group and checks header, names and initials. */
  async verifyGroupMembers(group: { name: string; count: number }) {
    await this.newActionItemDialog
      .getByRole("button", { name: `Show members of ${group.name}`, exact: true })
      .click();
    const popup = this.page.getByRole("dialog", { name: `${group.name} members`, exact: true });
    await expect(popup).toBeVisible();
    await expect(popup).toContainText(new RegExp(`${escapeRegex(group.name)}\\s*${group.count} members`));

    const members = popup.getByRole("listitem");
    await expect(members).toHaveCount(group.count);

    // Each row holds two separate texts: the profile initial and the name.
    const rows = await members.evaluateAll((els) =>
      els.map((el) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const parts: string[] = [];
        while (walker.nextNode()) {
          const text = (walker.currentNode.textContent ?? "").trim();
          if (text) parts.push(text);
        }
        return parts;
      }),
    );
    for (const parts of rows) {
      const [initial, ...nameParts] = parts;
      const name = nameParts.join(" ");
      expect(name, `member row "${parts.join(" ")}" should show a name`).not.toBe("");
      expect(initial, `profile initial of ${name}`).toBe(name.charAt(0).toUpperCase());
    }
    await this.captureScreenshot("group-members");
  }

  // ---------- Assigned item with details and status changes ----------

  private titledRow(title: string): Locator {
    return this.itemRows.filter({
      has: this.page.getByRole("button", { name: title, exact: true }),
    });
  }

  /** Creates an individual item (Low, no end date) with a description, one sub-task and a Jira link. */
  async createAssignedItemWithDetails(
    title: string,
    assigneeName: string,
    details: { description: string; subTask: string; linkLabel: string; linkUrl: string },
  ) {
    await this.openNewActionItem();
    const dialog = this.newActionItemDialog;
    await dialog.getByRole("textbox", { name: "Title *", exact: true }).fill(title);
    await dialog.getByRole("textbox", { name: "Description", exact: true }).fill(details.description);
    await dialog.getByRole("button", { name: "Individual", exact: true }).click();
    await dialog.getByRole("combobox", { name: "Select", exact: true }).fill(assigneeName);
    await this.page.getByRole("option", { name: this.assigneePattern(assigneeName) }).click();
    await dialog.getByRole("combobox", { name: "Priority *" }).selectOption({ label: "Low" });
    await dialog.getByRole("radio", { name: "No end date", exact: true }).check();
    await dialog.getByRole("textbox", { name: "Add a sub-task…", exact: true }).fill(details.subTask);
    await dialog.getByRole("button", { name: "Add", exact: true }).first().click();
    await expect(dialog.getByText(details.subTask, { exact: true })).toBeVisible();
    await dialog.getByRole("textbox", { name: "Label (e.g. Design assets)", exact: true }).fill(details.linkLabel);
    await dialog
      .getByRole("combobox")
      .filter({ has: this.page.getByRole("option", { name: "Jira ticket", exact: true }) })
      .selectOption({ label: "Jira ticket" });
    await dialog.getByRole("textbox", { name: "https://…", exact: true }).fill(details.linkUrl);
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  }

  /** Reloads, opens the given view, searches the item and checks its saved status. */
  async verifyItemListedInView(scope: "Assigned to me" | "I assigned", title: string, status: string) {
    await this.page.reload();
    const row = this.titledRow(title);
    await this.findRecord({
      search: this.searchInput,
      text: title,
      record: row,
      prepare: async () => {
        await this.scopeButton(scope).click();
        await expect(this.scopeButton(scope)).toHaveAttribute("aria-pressed", "true");
      },
    });
    await expect(
      row.getByRole("combobox", { name: `Change status for ${title}`, exact: true }).locator("option:checked"),
    ).toHaveText(status);
    await this.captureScreenshot(`${scope}-${status}`);
  }

  async verifyChecklistItemShown(text: string) {
    await expect(this.checklistDialog.getByText(text, { exact: true })).toBeVisible();
  }

  /** Changes the status in the listed row, waits for the save and checks the row shows it without a reload. */
  async changeRowStatus(title: string, status: "In Progress" | "Completed") {
    const select = this.titledRow(title).getByRole("combobox", { name: `Change status for ${title}`, exact: true });
    const saved = this.page.waitForResponse((response) =>
      ["POST", "PUT", "PATCH"].includes(response.request().method()),
    );
    await select.selectOption({ label: status });
    expect((await saved).ok(), `saving status ${status}`).toBe(true);
    // Completing a recurring item adds a Pending row with the same title, so two rows can match
    await expect(select.locator("option:checked").filter({ hasText: status })).toHaveCount(1);
  }

  // ---------- Title search and due date range ----------

  /** DD-MM-YYYY, the format the application shows. */
  private formatDueDate(date: Date): string {
    const two = (n: number) => String(n).padStart(2, "0");
    return `${two(date.getDate())}-${two(date.getMonth() + 1)}-${date.getFullYear()}`;
  }

  private async openRowEditDialog(title: string): Promise<Locator> {
    await this.titledRow(title).getByRole("button", { name: "More actions", exact: true }).click();
    await this.page.getByRole("menuitem", { name: "Edit", exact: true }).click();
    const dialog = this.page.getByRole("dialog", { name: /^Edit Action Item TRAC-\d+$/ });
    await expect(dialog.getByRole("textbox", { name: "Title *", exact: true })).toHaveValue(title);
    return dialog;
  }

  /** Sets Repeat on a listed item through Edit and saves. */
  async changeRepeat(title: string, repeat: "Daily" | "Weekly" | "Monthly") {
    const dialog = await this.openRowEditDialog(title);
    const select = dialog.getByRole("combobox", { name: "Repeat", exact: true });
    await select.selectOption({ label: repeat });
    await expect(select.locator("option:checked")).toHaveText(repeat);
    await dialog.getByRole("button", { name: "Save Changes", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  }

  /** Reloads, then checks the recurrence in the item's row and in its Edit dialog. */
  async verifySavedRepeat(title: string, repeat: "Daily" | "Weekly" | "Monthly") {
    await this.page.reload();
    await this.findRecord({
      search: this.searchInput,
      text: title,
      record: this.titledRow(title).getByRole("cell", { name: `${title} Repeats ${repeat.toLowerCase()}`, exact: true }),
    });
    await this.captureScreenshot(`repeat-${repeat}`);

    const dialog = await this.openRowEditDialog(title);
    await expect(
      dialog.getByRole("combobox", { name: "Repeat", exact: true }).locator("option:checked"),
    ).toHaveText(repeat);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  /** Creates an individual item (Low) with a due date and, optionally, a recurrence. */
  async createDatedItem(title: string, assigneeName: string, dueDate: Date, repeat?: "Daily" | "Weekly" | "Monthly", description?: string) {
    await this.openNewActionItem();
    const dialog = this.newActionItemDialog;
    await dialog.getByRole("textbox", { name: "Title *", exact: true }).fill(title);
    if (description) {
      await dialog.getByRole("textbox", { name: "Description", exact: true }).fill(description);
    }
    await dialog.getByRole("button", { name: "Individual", exact: true }).click();
    await dialog.getByRole("combobox", { name: "Select", exact: true }).fill(assigneeName);
    const option = this.page.getByRole("option", { name: this.assigneePattern(assigneeName) });
    await expect(option, `test data: assignee "${assigneeName}" is needed`).toBeVisible();
    await option.click();
    await dialog.getByRole("combobox", { name: "Priority *" }).selectOption({ label: "Low" });
    await dialog.getByRole("textbox", { name: "Due date", exact: true }).fill(this.formatDueDate(dueDate));
    if (repeat) {
      const select = dialog.getByRole("combobox", { name: "Repeat", exact: true });
      await select.selectOption({ label: repeat });
      await expect(select.locator("option:checked")).toHaveText(repeat);
    }
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  }

  /** Key and Project value of the single listed item with this title. */
  async readListedItem(title: string): Promise<{ key: string; project: string }> {
    const row = this.titledRow(title);
    const key = (await row.getByRole("button", { name: /^TRAC-\d+$/ }).innerText()).trim();
    const project = (await (await this.rowCell(row, "Project")).innerText()).trim();
    return { key, project };
  }

  /** After a recurring item is completed: checks the original and the new occurrence with the same title. */
  async verifyNextOccurrence(
    title: string,
    original: { key: string; project: string },
    expected: { description: string; priority: string; assignee: string; repeat: "Daily" | "Weekly" | "Monthly"; dueDate: Date },
  ) {
    const originalRow = this.titledRow(title).filter({
      has: this.page.getByRole("button", { name: original.key, exact: true }),
    });
    const nextRow = this.titledRow(title).filter({
      hasNot: this.page.getByRole("button", { name: original.key, exact: true }),
    });

    await this.page.reload();
    await this.findRecord({ search: this.searchInput, text: title, record: nextRow });
    await expect(this.titledRow(title), "the completed item and one new occurrence").toHaveCount(2);

    const statusOf = (row: Locator) =>
      row.getByRole("combobox", { name: `Change status for ${title}`, exact: true }).locator("option:checked");
    await expect(statusOf(originalRow)).toHaveText("Completed");
    await expect(statusOf(nextRow)).toHaveText("Pending");
    await expect(await this.rowCell(nextRow, "Due Date")).toHaveText(this.formatDueDate(expected.dueDate));
    await expect(await this.rowCell(nextRow, "Priority")).toHaveText(expected.priority);
    await expect(await this.rowCell(nextRow, "Assigned To")).toHaveText(expected.assignee);
    await expect(await this.rowCell(nextRow, "Project")).toHaveText(original.project);
    await expect(
      nextRow.getByRole("cell", { name: `${title} Repeats ${expected.repeat.toLowerCase()}`, exact: true }),
    ).toBeVisible();
    await this.captureScreenshot(`next-occurrence-${expected.repeat}`);

    const nextKey = (await nextRow.getByRole("button", { name: /^TRAC-\d+$/ }).innerText()).trim();
    await nextRow.getByRole("button", { name: "More actions", exact: true }).click();
    await this.page.getByRole("menuitem", { name: "Edit", exact: true }).click();
    const dialog = this.editItemDialog(nextKey);
    await expect(dialog.getByRole("textbox", { name: "Title *", exact: true })).toHaveValue(title);
    await expect(dialog.getByRole("textbox", { name: "Description", exact: true })).toHaveValue(expected.description);
    await expect(
      dialog.getByRole("combobox", { name: "Repeat", exact: true }).locator("option:checked"),
    ).toHaveText(expected.repeat);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  async verifyDatedItemListed(title: string, dueDate: Date) {
    const row = this.titledRow(title);
    await this.findRecord({ search: this.searchInput, text: title, record: row });
    await expect(await this.rowCell(row, "Due Date")).toContainText(this.formatDueDate(dueDate));
  }

  private async readListedRows(): Promise<{ key: string; title: string; due: string }[]> {
    const headers = (await this.itemsTable.getByRole("columnheader").allTextContents()).map((h) =>
      h.trim().toLowerCase(),
    );
    const columns = {
      key: headers.indexOf("key"),
      title: headers.indexOf("title"),
      due: headers.indexOf("due date"),
    };
    return this.itemRows.evaluateAll((rows, index) =>
      rows.map((row) => {
        const cells = row.querySelectorAll('td, [role="cell"]');
        return {
          key: (cells[index.key]?.textContent ?? "").trim(),
          title: (cells[index.title]?.querySelector("button")?.textContent ?? "").trim(),
          due: (cells[index.due]?.textContent ?? "").trim(),
        };
      }),
      columns,
    );
  }

  /** Searches by title and checks that exactly these items are the result. */
  async verifyTitleSearchResults(text: string, titles: string[]) {
    await this.searchActionItem(text);
    await expect
      .poll(async () => (await this.readListedRows()).map((r) => r.title).sort(), {
        message: `items listed for the search "${text}"`,
        timeout: 20_000,
      })
      .toEqual([...titles].sort());
    await expect
      .poll(() => this.statusCount("Total"), { message: "Total tile for the search result" })
      .toBe(titles.length);
    await this.captureScreenshot(`search-${titles.length}-results`);
  }

  /** Picks From and To in the Due date calendar of the Filters panel. */
  async applyDueDateRange(from: Date, to: Date) {
    await this.openFilters();
    await this.page.getByRole("button", { name: "Any", exact: true }).click();

    const month = this.page.getByRole("button", { name: "Choose month and year", exact: true });
    const target = from.toLocaleString("en-US", { month: "long", year: "numeric" });
    await expect(month).toBeVisible();
    if ((await month.innerText()).trim() !== target) {
      await this.page.getByRole("button", { name: "Next month", exact: true }).click();
    }
    await expect(month).toHaveText(target);

    await this.page.getByRole("button", { name: String(from.getDate()), exact: true }).click();
    await this.page.getByRole("button", { name: String(to.getDate()), exact: true }).click();
    await expect(
      this.page.getByRole("button", { name: `${this.formatDueDate(from)} – ${this.formatDueDate(to)}`, exact: true }),
    ).toBeVisible();
    await this.filtersDoneButton.click();
    await expect(this.filtersDoneButton).toBeHidden();
  }

  /** Reads every page of Individual assignments and checks each due date against the range. */
  async verifyDueDateRangeResults(from: Date, to: Date, present: string[], absent: string[]) {
    const sortable = (dmy: string) => dmy.split("-").reverse().join("");
    const first = sortable(this.formatDueDate(from));
    const last = sortable(this.formatDueDate(to));
    const inRange = (due: string) => {
      const date = due.match(/\d{2}-\d{2}-\d{4}/)?.[0];
      return !!date && sortable(date) >= first && sortable(date) <= last;
    };

    await expect
      .poll(
        async () => {
          const rows = await this.readListedRows();
          return rows.length > 0 && rows.every((r) => inRange(r.due));
        },
        { message: "the list should show only items due within the range", timeout: 20_000 },
      )
      .toBe(true);

    const all = await this.readAllPages(
      () => this.readListedRows(),
      (r) => r.key,
      () => this.sectionCount("Individual assignments"),
    );
    expect(
      all.filter((r) => !inRange(r.due)).map((r) => `${r.key} ${r.due}`),
      "items listed with a due date outside the range",
    ).toEqual([]);

    const titles = all.map((r) => r.title);
    for (const title of present) expect(titles, "item due within the range").toContain(title);
    for (const title of absent) expect(titles, "item due outside the range").not.toContain(title);
    await this.captureScreenshot("due-date-range");
  }

  // ---------- Edit group assignment ----------

  /** Creates a group assignment for a group with 2 to 8 members and returns the group. */
  async createGroupAssignment(title: string, priority: string, dueDate: string) {
    const group = await this.selectGroupWithUpToEightMembers();
    const dialog = this.newActionItemDialog;
    await dialog.getByRole("textbox", { name: "Title *", exact: true }).fill(title);
    await dialog.getByRole("combobox", { name: "Priority *" }).selectOption({ label: priority });
    await dialog.getByRole("textbox", { name: "Due date", exact: true }).fill(dueDate);
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(this.page.getByText("New Action Item Created Successfully", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(dialog).toBeHidden();
    return group;
  }

  /** Reloads and searches until the card of this title is the only group assignment listed. */
  private async findGroupAssignment(title: string) {
    await this.page.reload();
    await this.findRecord({
      search: this.searchInput,
      text: title,
      record: this.main.getByText(title, { exact: true }).first(),
      prepare: () => this.showSection("Group assignments"),
    });
    await expect(this.groupCardCheckboxes, `only the card of "${title}" should be listed`).toHaveCount(1);
  }

  /** Opens Edit on the only listed group card. Returns the dialog and the number of members it applies to. */
  private async openGroupEditDialog(title: string): Promise<{ dialog: Locator; members: number }> {
    const key = (await this.main.getByRole("button", { name: /^TRAC-\d+$/ }).innerText()).trim();
    const edit = this.main.getByRole("button", { name: "Edit", exact: true });
    await expect(edit, "Edit option of the group assignment").toBeVisible();
    await edit.click();
    const dialog = this.editItemDialog(key);
    await expect(dialog.getByRole("textbox", { name: "Title *", exact: true })).toHaveValue(title);
    const note = dialog.getByText(/changes apply to all \d+ members?/);
    await expect(note).toBeVisible();
    const members = Number((await note.innerText()).match(/apply to all (\d+) member/)?.[1] ?? 0);
    return { dialog, members };
  }

  /** Edits a group assignment and returns the number of members the dialog said it applies to. */
  async editGroupAssignment(
    title: string,
    changes: { title: string; description: string; priority: string; dueDate: string },
  ): Promise<number> {
    await this.findGroupAssignment(title);
    const { dialog, members } = await this.openGroupEditDialog(title);
    await dialog.getByRole("textbox", { name: "Title *", exact: true }).fill(changes.title);
    await dialog.getByRole("textbox", { name: "Description", exact: true }).fill(changes.description);
    await dialog.getByRole("combobox", { name: "Priority *" }).selectOption({ label: changes.priority });
    await dialog.getByRole("textbox", { name: "Due date", exact: true }).fill(changes.dueDate);
    await dialog.getByRole("button", { name: "Save Changes", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    return members;
  }

  /** Reloads and checks the saved values on the group card and in its Edit dialog. */
  async verifyGroupAssignmentSaved(
    expected: { title: string; description: string; priority: string; dueDate: string },
    groupName: string,
    members: number,
  ) {
    await this.findGroupAssignment(expected.title);
    await expect(this.main).toContainText(
      new RegExp(`${escapeRegex(expected.title)}\\s*${expected.priority}\\s*Pending`),
    );
    await expect(this.main).toContainText(new RegExp(`${escapeRegex(groupName)}\\s*·?\\s*${members} members?`));
    await expect(this.main).toContainText(new RegExp(`Due\\s*${expected.dueDate}`));
    await this.captureScreenshot("group-assignment-edited");

    const { dialog, members: savedMembers } = await this.openGroupEditDialog(expected.title);
    expect(savedMembers, "members the assignment applies to after the edit").toBe(members);
    await expect(dialog.getByRole("textbox", { name: "Description", exact: true })).toHaveValue(expected.description);
    await expect(dialog.getByRole("combobox", { name: "Priority *" }).locator("option:checked")).toHaveText(expected.priority);
    await expect(dialog.getByRole("textbox", { name: "Due date", exact: true })).toHaveValue(expected.dueDate);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  // ---------- No end date ----------

  /** Creates an individual item (Low) with No end date and the given links, and checks the success message. */
  async createNoEndDateItem(title: string, assigneeName: string, links: { label: string; url: string }[]) {
    await this.openNewActionItem();
    const dialog = this.newActionItemDialog;
    await expect(dialog).toBeVisible();

    const noEndDate = dialog.getByRole("radio", { name: "No end date", exact: true });
    await noEndDate.check();
    await expect(noEndDate).toBeChecked();
    await expect(dialog.getByRole("textbox", { name: "Due date", exact: true })).toBeHidden();

    await dialog.getByRole("textbox", { name: "Title *", exact: true }).fill(title);
    await dialog.getByRole("button", { name: "Individual", exact: true }).click();
    await dialog.getByRole("combobox", { name: "Select", exact: true }).click();
    const option = this.page.getByRole("option", { name: `${assigneeName} (Employee)`, exact: true });
    await expect(option, `test data: assignee "${assigneeName}" is needed`).toBeVisible();
    await option.click();
    await dialog.getByRole("combobox", { name: "Priority *" }).selectOption({ label: "Low" });

    const urlInput = dialog.getByRole("textbox", { name: "https://…", exact: true });
    // The Links section follows the Checklist section, so its Add button is the last one
    const addLink = dialog.getByRole("button", { name: "Add", exact: true }).last();
    for (const link of links) {
      await dialog.getByRole("textbox", { name: "Label (e.g. Design assets)", exact: true }).fill(link.label);
      await dialog
        .getByRole("combobox")
        .filter({ has: this.page.getByRole("option", { name: "Jira ticket", exact: true }) })
        .selectOption({ label: "Other" });
      await urlInput.fill(link.url);
      await expect(addLink, "Add button of the Links section").toBeEnabled();
      await addLink.click();
      await expect(urlInput).toHaveValue("");
      await expect(dialog.getByText(link.label).first()).toBeVisible();
    }
    await this.captureScreenshot("no-end-date-form");

    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(this.page.getByText("New Action Item Created Successfully", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(dialog).toBeHidden();
  }

  /** Reloads, then checks that the item has no due date in the list and in its Edit dialog. */
  async verifyNoEndDateItemSaved(title: string) {
    await this.page.reload();
    const row = this.titledRow(title);
    await this.findRecord({ search: this.searchInput, text: title, record: row });
    await expect(await this.rowCell(row, "Due Date")).toHaveText("—");
    await this.captureScreenshot("no-end-date-listed");

    const dialog = await this.openRowEditDialog(title);
    await expect(dialog.getByRole("radio", { name: "No end date", exact: true })).toBeChecked();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  


}
