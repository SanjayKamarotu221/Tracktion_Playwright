import { Locator, expect } from "@playwright/test";
import { BasePage } from "./BasePage";

export class LoginPage extends BasePage {
  // ---------- Locators original scripts ----------
  readonly logo: Locator = this.page.locator("//img[@src='/Logo.jpg']"); // XPath
  readonly welcomeHeading: Locator = this.page.getByRole("heading", {
    name: "Welcome back",
  });
  readonly emailInput: Locator = this.page.getByRole("textbox", {
    name: "email",
  });
  readonly passwordInput: Locator = this.page.getByRole("textbox", {
    name: "password",
  });
  readonly signInButton: Locator = this.page.getByRole("button", {
    name: "Sign In",
  });

  // ---------- Actions ----------
  async open() {
    await this.navigate("/login");
  }

  async login(email: string, password: string) {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.signInButton.click();
  }

  // ---------- Verifications ----------
  async verifyLoginPageLoaded() {
    await expect(this.logo).toBeVisible();
    await expect(this.welcomeHeading).toContainText("Welcome");
  }
}
