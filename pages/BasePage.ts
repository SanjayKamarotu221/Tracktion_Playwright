import { expect, Locator, Page, test } from '@playwright/test';

/** Reads what the CURRENT page of a list shows. */
export type PageReader<T> = () => Promise<T[]>;

export interface RecordSearch {
  search: Locator; // search box of the list
  text: string; // unique name or ID
  record: Locator; // the row / card that must appear
  prepare?: () => Promise<void>; // filters to set before searching (a refresh resets them)
}


export class BasePage {
  constructor(protected readonly page: Page) {}

  async navigate(path: string) {
    await this.page.goto(path);
  }

  async getTitle(): Promise<string> {
    return this.page.title();
  }

  /** Signs out by dropping the stored session, from any state of the app. */
  async clearSession() {
    await this.page.context().clearCookies();
    await this.page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
  }

  // ---------- Lists (use these for every list, do not write paging or searching again) ----------

  private readonly pagination: Locator = this.page.getByRole('navigation', { name: 'Pagination' });

  /**
   * Every record of a list, from all its pages, however many there are and whatever their size.
   * keyOf: unique text of a record. total: the number the list itself shows; other people change the
   * data meanwhile, so the list is read again until both agree.
   */
  async readAllPages<T>(readPage: PageReader<T>, keyOf: (record: T) => string, total?: () => Promise<number>): Promise<T[]> {
    const next = this.pagination.getByRole('button', { name: 'Next page', exact: true });
    const first = this.pagination.getByRole('button', { name: 'Page 1', exact: true });
    const current = this.pagination.locator('[aria-current]');
    const firstKey = async () => (await readPage()).map(keyOf)[0];
    let all = new Map<string, T>();

    await expect(async () => {
      all = new Map();
      if ((await first.isVisible()) && (await current.innerText()) !== '1') {
        await first.click();
        await expect(current).toHaveText('1');
      }
      for (;;) {
        const records = await readPage();
        records.forEach((r) => all.set(keyOf(r), r));
        if (!(await next.isVisible()) || (await next.isDisabled())) break;
        const page = Number(await current.innerText());
        await next.click();
        await expect(current).toHaveText(String(page + 1));
        // The page number changes before the records do
        if (records.length) await expect.poll(firstKey).not.toBe(keyOf(records[0]));
      }
      if (total) expect(all.size, 'records read from all pages, compared with the total the list shows').toBe(await total());
    }).toPass({ timeout: 90_000, intervals: [1_000] });

    return [...all.values()];
  }

  /** Searches one record. Types again and refreshes, because the application can show a new record late. */
  async findRecord({ search, text, record, prepare }: RecordSearch) {
    let refresh = false;
    await expect(async () => {
      if (refresh) await this.page.reload();
      refresh = true;
      await prepare?.();
      await search.fill('');
      await search.fill(text);
      await expect(record).toBeVisible({ timeout: 4_000 });
    }, `"${text}" not found after 30 s and several refreshes`).toPass({ timeout: 30_000, intervals: [1_000] });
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
