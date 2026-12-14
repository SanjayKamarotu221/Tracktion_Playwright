
import { Locator, expect, TestInfo } from "@playwright/test";
import { BasePage } from "./BasePage";

export class ProjectsPage extends BasePage {

  // ---------- Locators ----------

  readonly projectsMenu: Locator = this.page.getByRole("link", {
    name: "Projects",
  });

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

}
