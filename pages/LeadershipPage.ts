import { Locator, expect } from '@playwright/test';
import { BasePage } from './BasePage';

export type LeadershipTile = 'Total items' | 'Completed' | 'Overdue' | 'Blocked';
export type StatusBreakdown = 'Completed' | 'In progress' | 'Pending' | 'Blocked';
export type AgingBucket = '7+ days late' | '1–6 days late' | 'Due within a week' | 'Due later';
export type QueueTab =
  | 'Needs attention' | 'Overdue' | 'Blocked' | 'Group tasks' | 'Open' | 'Completed' | 'All';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class LeadershipPage extends BasePage {
  // ---------- Locators ----------
  readonly leadershipMenu = this.page.getByRole('link', { name: 'Leadership', exact: true });
  readonly main = this.page.getByRole('main');
  readonly greeting = this.main.getByText(/· Leadership$/);
  readonly deliveredHeading = this.main.getByRole('heading', { name: 'How much have we delivered?' });
  readonly agingHeading = this.main.getByRole('heading', { name: 'How late is the open work?' });
  readonly openItemsSummary = this.main.getByText(/^\d+ open items by urgency$/);
  readonly actionQueueTabs = this.main.getByRole('tablist', { name: 'Action queue filter' });

  /** KPI tile, e.g. "Total items View items → 56 -132 vs prior month". */
  metricTile(name: LeadershipTile): Locator {
    return this.main.getByRole('button', { name: new RegExp(`^${escapeRegex(name)} View items`) });
  }

  /** Legend row under the delivery donut, e.g. "Completed 21 38%". */
  statusBreakdownItem(name: StatusBreakdown): Locator {
    return this.main.getByRole('listitem').filter({ hasText: new RegExp(`^${escapeRegex(name)}\\s*\\d+`) });
  }

  /** Bucket in "How late is the open work?", e.g. "7+ days late 7". */
  agingBucket(name: AgingBucket): Locator {
    return this.main.getByRole('listitem').filter({ hasText: new RegExp(`^${escapeRegex(name)}\\s*\\d+$`) });
  }

  queueTab(name: QueueTab): Locator {
    return this.actionQueueTabs.getByRole('tab', { name: new RegExp(`^${escapeRegex(name)} \\d+$`) });
  }

  // ---------- Actions ----------
  async openLeadership() {
    await this.leadershipMenu.click();
    await this.verifyLeadershipPageLoaded();
  }

  // ---------- Readers ----------
  private async numberIn(locator: Locator, after = ''): Promise<number> {
    const text = (await locator.innerText()).replace(after, '');
    const match = text.match(/\d+/);
    if (!match) throw new Error(`No number found in: ${text}`);
    return Number(match[0]);
  }

  /** Tile value: the first standalone number line ("Total items\nView items →\n56\n..."). */
  async metricValue(name: LeadershipTile): Promise<number> {
    const lines = (await this.metricTile(name).innerText()).split('\n').map(l => l.trim());
    const value = lines.find(l => /^\d+$/.test(l));
    if (value === undefined) throw new Error(`No value in ${name} tile: ${lines.join(' | ')}`);
    return Number(value);
  }

  async statusBreakdownValue(name: StatusBreakdown): Promise<number> {
    return this.numberIn(this.statusBreakdownItem(name));
  }

  async agingValue(name: AgingBucket): Promise<number> {
    // Strip the label first: "7+ days late" / "1–6 days late" contain digits themselves.
    return this.numberIn(this.agingBucket(name), name);
  }

  async queueTabValue(name: QueueTab): Promise<number> {
    return this.numberIn(this.queueTab(name), name);
  }

  async openItemsCount(): Promise<number> {
    return this.numberIn(this.openItemsSummary);
  }

  /**
   * Opens a queue tab and returns how late each listed item is, in days,
   * across every page of the "What needs action?" table (0 when not late).
   */
  async queueDaysLate(tab: QueueTab): Promise<number[]> {
    await this.queueTab(tab).click();
    await expect(this.queueTab(tab)).toHaveAttribute('aria-selected', 'true');

    const table = this.main.getByRole('table').last();
    const next = this.main.getByRole('navigation', { name: 'Pagination' }).getByRole('button', { name: 'Next page', exact: true });
    const days: number[] = [];
    for (let guard = 0; guard < 100; guard++) {
      const rows = table.getByRole('row').filter({ has: this.page.getByRole('cell') });
      for (const text of await rows.allInnerTexts()) {
        const m = text.match(/(\d+)d late/);
        days.push(m ? Number(m[1]) : 0);
      }
      if (!(await next.isVisible()) || (await next.isDisabled())) break;
      const firstRow = await rows.first().innerText();
      await next.click();
      await expect(rows.first()).not.toHaveText(firstRow);
    }
    return days;
  }

  // ---------- Verifications ----------
  async verifyLeadershipPageLoaded() {
    await expect(this.page).toHaveURL(/\/leadership/);
    await expect(this.greeting).toBeVisible({ timeout: 20_000 });
    await expect(this.deliveredHeading).toBeVisible();
    await expect(this.metricTile('Total items')).toBeVisible();
    await this.waitForMetricsToSettle();
  }

  /** Tile numbers count up on load; wait until two reads 500 ms apart agree. */
  async waitForMetricsToSettle() {
    const snapshot = async () => [
      await this.metricValue('Total items'),
      await this.metricValue('Completed'),
      await this.metricValue('Overdue'),
      await this.metricValue('Blocked'),
      await this.queueTabValue('All'),
    ].join(',');

    let previous = '';
    await expect.poll(async () => {
      const current = await snapshot();
      const settled = current === previous;
      previous = current;
      return settled;
    }, { timeout: 15_000, intervals: [500] }).toBe(true);
  }
}
