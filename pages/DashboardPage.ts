import { Locator, expect } from '@playwright/test';
import { BasePage } from './BasePage';


export class DashboardPage extends BasePage {
  // ---------- Locators ----------
  readonly accountMenu =this.page.getByRole('button', { name: 'Account menu' });
  readonly logoutMenuItem =this.page.getByRole('menuitem', { name: 'Logout' });
  readonly clickonnewactionbutton =this.page.getByRole('button',{name : '+ New Action Item'});
  
  
  // ---------- Actions ----------
  async logout() {
    await this.accountMenu.click();
    await this.logoutMenuItem.click();
  }

  async verifyandclickingNewActionItem(){

    await expect(this.clickonnewactionbutton).toBeVisible();
    await this.clickonnewactionbutton.click();

  }
}
