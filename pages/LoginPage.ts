import { Locator, expect } from "@playwright/test";
import { BasePage } from "./BasePage";

/** "admin@example.com" -> "ad***@example.com": identifies the account without leaking it into logs. */
function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return domain ? `${user.slice(0, 2)}***@${domain}` : "***";
}

export class LoginPage extends BasePage {
  // ---------- Locators original scripts ----------
  readonly logo: Locator = this.page.locator("//img[@src='/Logo.jpg']"); // XPath
  readonly welcomeHeading: Locator = this.page.getByRole("heading", { name: "Welcome back",});
  readonly emailInput: Locator = this.page.getByRole("textbox", {
    name: "email",
  });
  readonly passwordInput: Locator = this.page.getByRole("textbox", {
    name: "password",
  });
  readonly signInButton: Locator = this.page.getByRole("button", {
    name: "Sign In", exact: true });
  /** Shown on the login form when sign-in fails, e.g. "Invalid credentials". */
  readonly loginError: Locator = this.page.getByRole("alert");

  // ---------- Actions ----------
  async open() {
    await this.navigate("/login");
  }

  /**
   * Types the password without showing it in the reports: fill() would put the value in
   * the step name (Fill "<password>"), which the HTML and Allure reports save as plain text.
   */
  async enterPassword(password: string) {
    await expect(this.passwordInput).toBeEditable();
    await this.passwordInput.evaluate((element, value) => {
      const input = element as HTMLInputElement;
      input.focus();
      // The native setter, so that React notices the change
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, password);
  }

  /**
   * Signs in and waits until the app leaves /login. If the login form shows an
   * error instead, fails with that message (e.g. "Invalid credentials"), so a bad
   * account or CI secret is reported directly rather than as a URL mismatch later.
   */
  async login(email: string, password: string, timeout = 20_000) {
    await this.emailInput.fill(email);
    await this.enterPassword(password);
    await this.signInButton.click();

    const outcome = await Promise.race([
      this.page
        .waitForURL((url) => !url.pathname.startsWith("/login"), { timeout })
        .then(() => "signed-in" as const),
      this.loginError
        .waitFor({ state: "visible", timeout })
        .then(() => "error" as const),
    ]).catch(() => "timeout" as const);

    if (outcome === "error") {
      const message = (await this.loginError.innerText()).trim();
      throw new Error(`Login failed for ${maskEmail(email)}: "${message}"`);
    }
    if (outcome === "timeout") {
      throw new Error(
        `Login did not complete for ${maskEmail(email)} within ${timeout}ms: ` +
          `still on ${new URL(this.page.url()).pathname} with no error shown`,
      );
    }
  }

  // ---------- Verifications ----------
  async verifyLoginPageLoaded() {
    await expect(this.logo).toBeVisible();
    await expect(this.welcomeHeading).toContainText("Welcome");
  }
}
