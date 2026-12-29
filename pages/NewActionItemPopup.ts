import { expect } from "@playwright/test";
import { BasePage } from "./BasePage";

export class NewActionItemPop extends BasePage{

readonly VerifyPopup = this.page.getByRole('heading', {name:'New Action Item'});
readonly dialog = this.page.getByRole('dialog');
readonly Entertitle = this.page.locator("//input[@id='ai-title']");
readonly EnterTestOps_Project = this.page.locator("//input[@id='ai-project']");
readonly selectTestOps_Project = this.page.locator("//button[text()='TestOps_Project']");
readonly Enterassigne = this.page.locator("//input[@id='ai-assignee']");
readonly EnterGRPassigne = this.page.locator("//input[@id='ai-group']");
readonly selecttheAssigne =this.page.locator("//button[text()='Sanjay Kamarotu (Member)']");
readonly selecttheGRPAssigne =this.page.locator("//button[text()='Test GRP S (2 members)']");
readonly noEndDateRadio = this.page.getByRole('radio', { name: 'No end date', exact: true });
readonly selectPriority = this.page.getByRole('combobox',{name:'Priority '});
readonly Clickoncreate = this.dialog.getByRole('button', { name: 'Create', exact: true });
readonly ClickonGroup = this.page.locator("//button[text()='Group']");
readonly titleInput = this.dialog.getByRole('textbox', { name: 'Title *', exact: true });
/** By id: its accessible name is the placeholder, which changes ("Select" / "Select a project first…"). */
readonly individualAssigneeInput = this.dialog.locator('#ai-assignee');
readonly projectInput = this.dialog.locator('#ai-project');
/** Suggestions of the Project / Assignee fields, not the options of the native dropdowns. */
readonly suggestions = this.dialog.locator('[role="option"]');
readonly repeatSelect = this.dialog.getByRole('combobox', { name: 'Repeat', exact: true });
readonly dueDateRadio = this.dialog.getByRole('radio', { name: 'Due date *', exact: true });
readonly dueDateInput = this.dialog.getByRole('textbox', { name: 'Due date', exact: true });
readonly prioritySelect = this.dialog.getByRole('combobox', { name: 'Priority *', exact: true });
readonly createButton = this.dialog.getByRole('button', { name: 'Create', exact: true });



async VerifynewactionPopup() {
  await this.verifyNewActionPopup();
}

async verifyNewActionPopup() {
  await expect(this.VerifyPopup).toBeVisible();
}

async EnterTitle(){

    await this.Entertitle.fill('Playwright Automation');

}

async selectProject(){

    await this.EnterTestOps_Project.fill("TestOps_Project");
    await this.selectTestOps_Project.click();

}

async selectNoEndDate() {
  await this.noEndDateRadio.check();
}

async SelectAssigne(){

    await this.Enterassigne.fill("Sanjay Kamarotu");
    await this.selecttheAssigne.click();

}

async Selectpriority() {
  await this.selectPriority.selectOption('LOW');
}

async Clickoncreatebutton() {
  await this.Clickoncreate.click();
}

async SelectGRP() {
  await this.ClickonGroup.click();
}


async SelectGRPAssigne(){

    await this.EnterGRPassigne.fill("Test GRP S (2 members)");
    await this.selecttheGRPAssigne.click();

}

async createHighPriorityActionItem(assigneeName: string) {
  await expect(this.dialog).toBeVisible();

  await this.individualAssigneeInput.fill(assigneeName);
  const assigneeOption = this.dialog.getByRole('option').filter({ hasText: assigneeName }).first();
  await expect(assigneeOption).toBeVisible();
  await assigneeOption.click();

  const dueDate = this.getFutureDueDate();
  await expect(this.dueDateRadio).toBeChecked();
  await this.dueDateInput.fill(dueDate);
  await this.prioritySelect.selectOption({ label: 'High' });

  await this.createButton.click();
  await expect(this.dialog).toBeVisible();
  await expect(this.titleInput).toHaveValue('');

  const title = `Tracktion QA action item ${Date.now()}`;
  await this.titleInput.fill(title);
  await this.createButton.click();
  await expect(this.dialog).toBeHidden();

  return { title, dueDate };
}

readonly assigneeValidationMessage = this.dialog.getByText(/assignee.*(required|select|choose)|(required|select|choose).*assignee/i);

/**
 * Lead and Employee must pick a project first (projectRequired): until then Assignee is
 * disabled and says so. For the other roles Project is optional and Assignee is ready.
 */
async verifyFormDefaults(projectRequired: boolean) {
  await expect(this.dialog).toBeVisible();

  await expect.soft(this.projectInput, 'Project is blank').toHaveValue('');
  await expect.soft(this.projectInput, 'Project shows "Select"').toHaveAttribute('placeholder', 'Select');
  await expect.soft(this.prioritySelect.locator('option:checked'), 'Priority default').toHaveText('Select');
  await expect.soft(this.repeatSelect.locator('option:checked'), 'Repeat default').toHaveText('Select');

  if (projectRequired) {
    await expect(this.individualAssigneeInput, 'Assignee waits for a project').toBeDisabled();
    await expect.soft(this.individualAssigneeInput).toHaveAttribute('placeholder', 'Select a project first…');
  }
}

async selectFirstProject() {
  await this.projectInput.click();
  await this.suggestions.first().click();
  await expect(this.projectInput).not.toHaveValue('');
}

async verifyAssigneeBlank() {
  await expect(this.individualAssigneeInput).toBeEnabled();
  await expect(this.individualAssigneeInput, 'Assignee is blank by default').toHaveValue('');
  await expect(this.individualAssigneeInput, 'Assignee shows "Select"').toHaveAttribute('placeholder', 'Select');
}

async verifySubmitBlockedWithoutAssignee(title: string) {
  await this.titleInput.fill(title);
  await this.dueDateRadio.check();
  await this.dueDateInput.fill(this.getFutureDueDate());
  await this.prioritySelect.selectOption({ label: 'High' });
  await expect(this.individualAssigneeInput).toHaveValue('');
  await expect(this.assigneeValidationMessage).toHaveCount(0);

  await this.createButton.click();

  await expect(this.assigneeValidationMessage.first()).toBeVisible();
  await expect(this.dialog).toBeVisible();
  await expect(this.titleInput).toHaveValue(title);
}

private getFutureDueDate(daysFromToday = 7): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}-${month}-${date.getFullYear()}`;
}

}