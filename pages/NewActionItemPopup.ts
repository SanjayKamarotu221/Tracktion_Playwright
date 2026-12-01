import { expect } from "@playwright/test";
import { BasePage } from "./BasePage";

export class NewActionItemPop extends BasePage{

readonly VerifyPopup = this.page.getByRole('heading', {name:'New Action Item'});
readonly Entertitle = this.page.locator("//input[@id='ai-title']");
readonly EnterTestOps_Project = this.page.locator("//input[@id='ai-project']");
readonly selectTestOps_Project = this.page.locator("//button[text()='TestOps_Project']");
readonly Enterassigne = this.page.locator("//input[@id='ai-assignee']");
readonly EnterGRPassigne = this.page.locator("//input[@id='ai-group']");
readonly selecttheAssigne =this.page.locator("//button[text()='Sanjay Kamarotu (Member)']");
readonly selecttheGRPAssigne =this.page.locator("//button[text()='Test GRP S (2 members)']");
readonly noEndDateRadio = this.page.getByRole('radio', { name: 'No end date' });
readonly selectPriority = this.page.getByRole('combobox',{name:'Priority '});
readonly Clickoncreate = this.page.getByRole('button',{name:'Create'});
readonly ClickonGroup = this.page.locator("//button[text()='Group']");



async VerifynewactionPopup() {

  await this.page.waitForTimeout(2000);
  const actualText = await this.VerifyPopup.innerText();
  expect(actualText.trim()).toBe('New Action Item');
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

}