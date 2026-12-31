
import { Locator, Request, expect, test, TestInfo } from "@playwright/test";
import { BasePage } from "./BasePage";

export interface ListedProject {
  name: string;
  path: string;
  completedItems?: number;
  totalItems?: number;
}

export class ProjectsPage extends BasePage {

  // ---------- Locators ----------

  readonly projectsMenu: Locator = this.page.getByRole("link", {
    name: "Projects", exact: true });

  readonly projectsHeading: Locator = this.page.getByRole("heading", {
    name: "Projects",
    exact: true,
  });

  readonly projectUpdateHealthHeading: Locator =
    this.page.getByRole("heading", {
      name: "Progress Updates",
      exact: true,
    });

  readonly healthDropdown: Locator = this.page.locator("#pu-health");

  readonly updateComment: Locator = this.page.getByPlaceholder(
    "What's the latest on this project?"
  );

  readonly postUpdatesButton: Locator = this.page.getByRole("button", {
    name: "Post update",
    exact: true,
  });

  /** Prefix of the comment the Admin test posts; each run appends a timestamp. */
  static readonly ADMIN_UPDATE_PREFIX =
    "Testing Project Update Health status change by Admin.";

  // ---------- Project Locators ----------

  readonly selectedProjectHeading = (projectName: string): Locator =>
    this.page.getByRole("heading", {
      name: projectName,
      exact: true,
    });

  getProjectCard(projectName: string): Locator {
    return this.page.getByRole("link", {
      name: new RegExp(projectName, "i"),
    });
  }

  // ---------- Actions ----------

  async openProjects() {
    await this.projectsMenu.click();
  }

  async selectProject(projectName: string) {
    const projectCard = this.getProjectCard(projectName);

    await expect(projectCard).toBeVisible();
    await projectCard.click();
  }

  async postProjectUpdate(status: string, comment: string) {
    await expect(this.healthDropdown).toBeVisible();

    await this.healthDropdown.selectOption({
      label: status,
    });

    await this.updateComment.fill(comment);

    await expect(this.postUpdatesButton).toBeEnabled();
    await this.postUpdatesButton.click();
  }

  // ---------- Verifications ----------

  async verifyProjectsPageLoaded() {
    await expect(this.projectsHeading).toBeVisible();
  }

  async verifyProjectOpened(projectName: string) {
    await expect(this.selectedProjectHeading(projectName)).toBeVisible();
  }

  // Admin: Verify Health update controls are available

  async verifyProjectUpdateHealthVisible() {
    await expect(this.projectUpdateHealthHeading).toBeVisible();
    await expect(this.healthDropdown).toBeVisible();
    await expect(this.updateComment).toBeVisible();
    await expect(this.postUpdatesButton).toBeVisible();
  }

  async verifyProjectHealthStatus(status: string) {
    await expect(this.healthDropdown).toHaveValue(
      this.getHealthValue(status)
    );
  }

  async verifyCompletedHealthStatusBlocked() {
    await expect(this.healthDropdown).toBeVisible();
    await expect(
      this.healthDropdown.getByRole("option", { name: "Completed", exact: true })
    ).toBeDisabled();
  }

  async verifyProjectUpdateComment(comment: string) {
    await expect(
      this.page.getByText(comment, { exact: true })
    ).toBeVisible();
  }

  // Employee: Verify permitted Progress Update actions

  async verifyEmployeeProjectUpdatePermissions() {
    // Progress Updates section should be visible
    await expect(this.projectUpdateHealthHeading).toBeVisible();

    // Employee can view existing updates (the Admin test posts one per run)
    await expect(
      this.page
        .getByText(ProjectsPage.ADMIN_UPDATE_PREFIX, { exact: false })
        .first()
    ).toBeVisible();

    // Employee can post comments or updates
    await expect(this.updateComment).toBeVisible();
    await expect(this.postUpdatesButton).toBeVisible();

    // Employee cannot change Health status
    await expect(this.healthDropdown).toBeHidden();
  }

  // ---------- Project List ----------

  readonly projectCards: Locator = this.page.getByRole("main").getByRole("link");

  /** The list shows "0 projects" while it is loading, so only a non-zero count means loaded. */
  readonly loadedProjectCount: Locator = this.page
    .getByRole("main")
    .getByText(/^[1-9]\d* projects?$/);

  readonly projectSearch: Locator = this.page.getByRole("textbox", { name: "Search projects by name…" });

  readonly projectNotFound: Locator = this.page.getByText("Project not found", { exact: true });

  readonly projectOwner: Locator = this.page.getByRole("main").getByText(/^Owner: /);

  readonly projectMembers: Locator = this.page
    .getByRole("main")
    .locator("section")
    .filter({ has: this.page.getByRole("heading", { name: "Members", exact: true }) })
    .getByTitle(/^Role: /);

  /** Every project in the list, read after the list has finished loading. */
  async getListedProjects(): Promise<ListedProject[]> {
    await expect(
      this.loadedProjectCount,
      "the Projects list should load with at least one project"
    ).toBeVisible({ timeout: 20_000 });

    return this.readAllPages(
      () =>
        this.projectCards.evaluateAll((cards) =>
          cards.map((card) => {
            const progress = card.textContent?.match(/(\d+)\/(\d+) items complete/);
            return {
              name: card.querySelector("h2")?.textContent?.trim() ?? "",
              path: card.getAttribute("href") ?? "",
              completedItems: progress ? Number(progress[1]) : undefined,
              totalItems: progress ? Number(progress[2]) : undefined,
            };
          })
        ),
      (project) => project.path,
      async () => parseInt(await this.loadedProjectCount.innerText(), 10)
    );
  }

  /** Opens a project whose linked action items are not all complete, without changing project data. */
  async openProjectWithIncompleteItems(): Promise<ListedProject> {
    const projects = await this.getListedProjects();
    const project = projects.find(
      (listed) =>
        listed.totalItems !== undefined &&
        listed.completedItems !== undefined &&
        listed.completedItems < listed.totalItems
    );
    if (!project || project.completedItems === undefined || project.totalItems === undefined) {
      throw new Error("No project with incomplete linked Action Items was found in the Projects list.");
    }

    await this.openProjectByPath(project.path, project.name);

    const linkedItems = this.page.getByRole("listitem");
    await expect(linkedItems).toHaveCount(project.totalItems);
    await expect(linkedItems.filter({ hasText: "Completed" })).toHaveCount(project.completedItems);
    return project;
  }

  /** Opens each project and tells whether the person is its owner or one of its members. */
  private async splitByInvolvement(projects: ListedProject[], person: string) {
    const involved: string[] = [];
    const notInvolved: string[] = [];
    // Every project is opened, so the time needed grows with the list
    test.info().setTimeout(Math.max(test.info().timeout, 90_000 + projects.length * 8_000));

    for (const project of projects) {
      await this.navigate(project.path);
      const heading = this.selectedProjectHeading(project.name);
      if (project.name.startsWith("AUTO ")) {
        // Test data: another test may have deleted it since the list was read
        await expect(heading.or(this.projectNotFound)).toBeVisible();
        if (await this.projectNotFound.isVisible()) continue;
      }
      await expect(heading).toBeVisible();
      await expect(this.projectOwner).toBeVisible();

      const owner = (await this.projectOwner.innerText()).replace(/^Owner:\s*/, "").trim();
      // First text node only: a member chip can also contain a "Lead" badge
      const members = await this.projectMembers.evaluateAll((chips) =>
        chips.map((chip) => chip.firstChild?.textContent?.trim() ?? "")
      );

      (owner === person || members.includes(person) ? involved : notInvolved).push(project.name);
    }
    return { involved, notInvolved };
  }

  async verifyPersonInvolvedInAll(projects: ListedProject[], person: string) {
    const { notInvolved } = await this.splitByInvolvement(projects, person);
    expect(notInvolved, `projects shown although ${person} is not owner or member`).toEqual([]);
  }

  async verifyPersonInvolvedInNone(projects: ListedProject[], person: string) {
    expect(
      projects.length,
      "at least one hidden project is needed to prove that projects are hidden"
    ).toBeGreaterThan(0);
    const { involved } = await this.splitByInvolvement(projects, person);
    expect(involved, `projects hidden although ${person} is owner or member`).toEqual([]);
  }

  // ---------- Health Status Mapping ----------

  private getHealthValue(status: string): string {
    const healthStatuses: Record<string, string> = {
      "On Track": "ON_TRACK",
      "At Risk": "AT_RISK",
      "Off Track": "OFF_TRACK",
      "On Hold": "ON_HOLD",
      Completed: "COMPLETED",
    };

    const value = healthStatuses[status];

    if (!value) {
      throw new Error(`Invalid health status: ${status}`);
    }

    return value;
  }

  // ---------- Screenshot ----------

  
async captureProjectHealthScreenshot(testInfo: TestInfo) {
  // Wait until the project details are visible
  await expect(this.selectedProjectHeading("projects or testing v5fs0k"))
    .toBeVisible();

  // Wait until Progress Updates section is loaded
  await expect(this.projectUpdateHealthHeading).toBeVisible();

  // Wait until the loading indicator disappears, if present
  await expect(
    this.page.getByText("Loading...", { exact: true })
  ).toBeHidden();

  // Capture screenshot after page is ready
  await testInfo.attach("project-details-loaded", {
    body: await this.page.screenshot({
      fullPage: true,
      animations: "disabled",
    }),
    contentType: "image/png",
  });
}

  // ---------- Own Project and Members ----------

  private readonly manageMembersDialog: Locator = this.page.getByRole("dialog", {
    name: "Manage Members",
    exact: true,
  });

  /** Creates a project, opens it and returns its path. */
  async createProject(projectName: string): Promise<string> {
    await this.page.getByRole("button", { name: "+ New Project", exact: true }).click();
    const dialog = this.page.getByRole("dialog", { name: "New Project", exact: true });
    await dialog.getByRole("textbox", { name: "Name *", exact: true }).fill(projectName);
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    const card = this.getProjectCard(projectName);
    await this.findRecord({ search: this.projectSearch, text: projectName, record: card });

    await card.click();
    await expect(this.selectedProjectHeading(projectName)).toBeVisible();
    return new URL(this.page.url()).pathname;
  }

  /**
   * Deletes a project a test created itself. Works from any state of a signed-in session; does nothing when
   * the project was never created.
   */
  async deleteOwnProject(projectName: string) {
    if (!/^AUTO .*\d{9,}$/.test(projectName)) throw new Error(`"${projectName}" was not created by a test and is never deleted`);
    const card = this.getProjectCard(projectName);
    const noMatch = this.page.getByText(`No projects match “${projectName}”.`, { exact: true });

    await this.navigate("/projects");
    await expect(this.loadedProjectCount).toBeVisible({ timeout: 20_000 });
    await this.projectSearch.fill(projectName);
    await expect(card.or(noMatch)).toBeVisible();
    if (await noMatch.isVisible()) return;

    await card.click();
    await expect(this.selectedProjectHeading(projectName)).toBeVisible();
    await this.page.getByRole("main").getByRole("button", { name: "Delete", exact: true }).click();
    const dialog = this.page.getByRole("dialog", { name: "Delete project", exact: true });
    await expect(dialog).toContainText(`Delete project "${projectName}"?`);
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    await this.navigate("/projects");
    await expect(this.loadedProjectCount).toBeVisible({ timeout: 20_000 });
    await this.projectSearch.fill(projectName);
    await expect(noMatch, `${projectName} should be deleted`).toBeVisible();
  }

  async openProjectByPath(path: string, projectName: string) {
    await this.navigate(path);
    await expect(this.selectedProjectHeading(projectName)).toBeVisible({ timeout: 20_000 });
  }

  private async findMemberCheckbox(name: string): Promise<Locator> {
    await this.manageMembersDialog.getByRole("textbox", { name: "Search members" }).fill(name);
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const checkbox = this.manageMembersDialog.getByRole("checkbox", { name: new RegExp(`^${escaped} \\(`) });
    await expect(checkbox).toBeVisible();
    return checkbox;
  }

  private async openManageMembers() {
    await this.page.getByRole("button", { name: "Manage members", exact: true }).click();
    await expect(this.manageMembersDialog).toBeVisible();
  }

  private async saveMembers() {
    await this.manageMembersDialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(this.manageMembersDialog).toBeHidden({ timeout: 15_000 });
  }

  /** Only Admin / Manager / Super Admin can choose a project role; a Lead has no such dropdown and adds plain members. */
  async addProjectMember(name: string, role: "Member" | "Lead") {
    await this.openManageMembers();
    await (await this.findMemberCheckbox(name)).check();
    if (role === "Lead") {
      await this.manageMembersDialog
        .getByRole("combobox", { name: `Project role for ${name}`, exact: true })
        .selectOption({ label: role });
    }
    await this.saveMembers();
  }

  async verifyProjectMember(name: string, role: "Member" | "Lead") {
    const chip = this.projectMembers.filter({ hasText: name });
    await expect(async () => {
      await this.page.reload();
      await expect(chip).toBeVisible({ timeout: 5_000 });
    }, "member not listed after 30 s and several refreshes").toPass({ timeout: 30_000, intervals: [2_000] });

    // The chip shows a badge only for a Lead
    await expect(chip.getByText("Lead", { exact: true })).toHaveCount(role === "Lead" ? 1 : 0);
  }

  async postProgressComment(comment: string) {
    await this.updateComment.fill(comment);
    await expect(this.postUpdatesButton).toBeEnabled();
    await this.postUpdatesButton.click();
  }

  // ---------- Direct requests (role restriction at the backend) ----------

  /** Runs a UI action and returns the write request that carried the comment. */
  private async captureWrite(comment: string, action: () => Promise<void>): Promise<Request> {
    const sent = this.page.waitForRequest(
      (request) =>
        ["POST", "PUT", "PATCH"].includes(request.method()) && (request.postData() ?? "").includes(comment)
    );
    await action();
    const request = await sent;
    const response = await request.response();
    expect(response?.ok(), `saving "${comment}" through the UI`).toBe(true);
    return request;
  }

  async postHealthUpdateCapturingRequest(status: string, comment: string): Promise<Request> {
    const request = await this.captureWrite(comment, () => this.postProjectUpdate(status, comment));
    expect(request.postData(), "the captured request should carry the health status").toContain(
      this.getHealthValue(status)
    );
    return request;
  }

  async postCommentCapturingRequest(comment: string): Promise<Request> {
    const request = await this.captureWrite(comment, () => this.postProgressComment(comment));
    await this.verifyProjectUpdateComment(comment);
    return request;
  }

  /**
   * Sends the captured health update again, without the UI, with other values.
   * The headers come from a request of the signed-in user; cookies come from the current session.
   * Returns the HTTP status.
   */
  async sendHealthUpdateDirectly(
    template: Request,
    sender: Request,
    from: { status: string; comment: string },
    to: { status: string; comment: string }
  ): Promise<number> {
    const headers = Object.fromEntries(
      Object.entries(await sender.allHeaders()).filter(
        ([name]) => !name.startsWith(":") && !["cookie", "content-length", "host"].includes(name)
      )
    );
    const data = (template.postData() ?? "")
      .replace(this.getHealthValue(from.status), this.getHealthValue(to.status))
      .replace(from.comment, to.comment);

    const response = await this.page.request.fetch(template.url(), {
      method: template.method(),
      headers,
      data,
    });
    return response.status();
  }

  async verifyHealthControlHidden() {
    await expect(this.projectUpdateHealthHeading).toBeVisible();
    await expect(this.updateComment).toBeVisible();
    await expect(this.healthDropdown).toBeHidden();
  }

  /**
   * For users without the health control: after a refresh, the badge next to the project name must still show
   * the given health. When the server saved the comment of the direct request, that update must be listed too,
   * so the health is read after the request took effect.
   */
  async verifyHealthUnchangedByDirectRequest(
    projectName: string,
    health: string,
    directComment: string,
    commentSaved: boolean
  ) {
    await this.page.reload();
    const heading = this.selectedProjectHeading(projectName);
    await expect(heading).toBeVisible({ timeout: 20_000 });
    await expect(this.projectUpdateHealthHeading).toBeVisible();

    const update = this.page.getByText(directComment, { exact: true });
    if (commentSaved) await expect(update).toBeVisible();

    await expect(
      heading.locator("..").getByText(health, { exact: true }),
      `project health should still be "${health}" after the direct request`
    ).toBeVisible();
    if (!commentSaved) await expect(update).toHaveCount(0);
  }

  /** Reloads and checks the saved health and which update comments are listed. */
  async verifyHealthAndUpdates(status: string, present: string[], absent: string[]) {
    await expect(async () => {
      await this.page.reload();
      for (const comment of present) {
        await expect(this.page.getByText(comment, { exact: true })).toBeVisible({ timeout: 4_000 });
      }
      await expect(this.healthDropdown).toHaveValue(this.getHealthValue(status), { timeout: 4_000 });
    }, "saved health update not shown after 30 s and several refreshes").toPass({ timeout: 30_000, intervals: [2_000] });

    for (const comment of absent) {
      await expect(this.page.getByText(comment, { exact: true })).toHaveCount(0);
    }
  }

}
