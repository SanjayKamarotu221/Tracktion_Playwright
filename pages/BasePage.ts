import { Page, test } from '@playwright/test';


export class BasePage {
  constructor(protected readonly page: Page) {}

  async navigate(path: string) {
    await this.page.goto(path);
  }

  async getTitle(): Promise<string> {
    return this.page.title();
  }

  /**
   * Full-page screenshot attached to the current test's report (HTML + Allure).
   * Call it after the state being verified has loaded, so it serves as evidence.
   */
  async captureScreenshot(name: string) {
    const body = await this.page.screenshot({ fullPage: true, animations: 'disabled' });
    await test.info().attach(name, { body, contentType: 'image/png' });
  }
}
