// What role does each account in .env REALLY have? Read from the application's Users page: free, no AI.
import { chromium, Page } from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';
import { accountPrefixes } from './context';

export interface AccountRole { role: string; status: string; projects: string }

/** Role each prefix is meant to have. LEAD is an Employee who leads a project; LEADERSHIP is not a role in the Users list. */
const EXPECTED: Record<string, string> = { USER: 'Super Admin', ADMIN: 'Admin', MANAGER: 'Manager', EMPLOYEE: 'Employee', LEAD: 'Employee' };

let known: Record<string, AccountRole> = {};
export const setRoles = (r: Record<string, AccountRole>) => { known = r; };

export async function readRoles(): Promise<Record<string, AccountRole>> {
  known = {};
  const set = accountPrefixes().filter((p) => process.env[`${p}_EMAIL`] && process.env[`${p}_PASSWORD`]);
  const browser = await chromium.launch();
  try {
    // Only administrators have the Users page
    for (const reader of ['USER', 'ADMIN'].filter((p) => set.includes(p))) {
      const page = await (await browser.newContext({ baseURL: process.env.BASE_URL, viewport: { width: 1920, height: 1080 } })).newPage();
      page.setDefaultTimeout(10_000);
      const found = await readFrom(page, reader, set).catch((e) => {
        console.log(`[manager] ${reader} cannot open the Users page (${String(e.message).split('\n')[0].slice(0, 120)})`);
        return undefined;
      });
      await page.context().close();
      if (found && Object.keys(found).length) {
        // Super Admin accounts are hidden from an Admin: an account that is set but not listed is worth saying
        const missing = set.filter((p) => !found[p]);
        if (missing.length) console.log(`[manager] not found in the Users list of ${reader}: ${missing.join(', ')}`);
        return (known = found);
      }
    }
  } finally {
    await browser.close();
  }
  return known;
}

async function readFrom(page: Page, reader: string, prefixes: string[]) {
  const login = new LoginPage(page);
  await login.open();
  await login.login(process.env[`${reader}_EMAIL`]!, process.env[`${reader}_PASSWORD`]!);
  const users = page.getByRole('link', { name: 'Users', exact: true });
  await users.click({ timeout: 6_000 }); // no Users page: the next administrator is tried
  const search = page.getByRole('main').or(page.getByRole('banner')).getByRole('textbox', { name: /search people/i }).first();
  await search.waitFor();
  await page.getByRole('main').getByRole('row').nth(1).waitFor();
  await page.getByRole('combobox', { name: 'Filter by status' }).selectOption({ label: 'All statuses' });
  const out: Record<string, AccountRole> = {};
  for (const p of prefixes) {
    const email = process.env[`${p}_EMAIL`]!;
    const row = page.getByRole('row').filter({ hasText: new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }).first();
    // The list may still be loading when the first name is typed, and then ignores it: type again once
    let seen = false;
    for (let i = 0; i < 2 && !seen; i++) {
      await search.fill('');
      await search.fill(email);
      seen = await row.waitFor({ timeout: 4_000 }).then(() => true, () => false);
    }
    if (!seen) continue;
    const cells = row.getByRole('cell');
    const picked = await row.locator('select option:checked').allInnerTexts();
    out[p] = {
      role: (picked[0] ?? (await cells.nth(2).innerText())).trim(),
      status: (await cells.nth(3).innerText()).trim(),
      projects: (await cells.nth(4).innerText()).trim().replace(/^—$/, ''),
    };
  }
  return out;
}

/** For the AI: facts instead of assumptions. */
export const rolesText = () =>
  Object.entries(known).map(([p, r]) => `${p} = ${r.role}${r.projects ? ` (${r.projects})` : ''}${/^active$/i.test(r.status) ? '' : ` [${r.status}]`}`).join(', ');

/** Accounts that cannot play their part. Unknown (not read) is not a problem. */
export function roleProblems(prefixes: string[]): string[] {
  return prefixes.flatMap((p) => {
    const r = known[p];
    if (!r) return [];
    if (!/^active$/i.test(r.status)) return [`${p}_EMAIL is ${r.status} in the application`];
    if (EXPECTED[p] && r.role.toLowerCase() !== EXPECTED[p].toLowerCase()) return [`${p}_EMAIL should be a ${EXPECTED[p]}, but the application says ${r.role}`];
    return [];
  });
}
