
import fs from 'fs';
import path from 'path';
import { chromium, Locator, Page, Request } from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';

export interface BrowseOptions {
  prompt: string;
  role?: string; 
  url?: string; 
  headed?: boolean;
  outDir: string;
  slug: string;
  forms?: string; // test case text: buttons named in it are opened so their form is captured too
}

export interface FormCapture { trigger: string; snapshot: string; fields: string }

export interface PageCapture {
  url: string;
  title: string;
  role?: string;
  followed?: string; 
  snapshot: string;
  forms: FormCapture[];
  snapshotFile: string;
  screenshotFile: string;
}

const ROLE_WORDS: [RegExp, string][] = [
  [/\bleadership\b/i, 'LEADERSHIP'],
  [/\bsuper ?admin\b/i, 'USER'],
  [/\badmin\b/i, 'ADMIN'],
  [/\bmanager\b/i, 'MANAGER'],
  [/\bemployee\b/i, 'EMPLOYEE'],
  [/\blead\b/i, 'LEAD'],
];

const hasCreds = (prefix: string) => !!process.env[`${prefix}_EMAIL`] && !!process.env[`${prefix}_PASSWORD`];


export function pickRole(prompt: string, role?: string): string | undefined {
  if (role) {
    const r = role.toUpperCase().replace(/[^A-Z]/g, '');
    return r === 'SUPERADMIN' || r === 'NONE' ? (r === 'NONE' ? undefined : 'USER') : r;
  }
  const named = ROLE_WORDS.find(([re]) => re.test(prompt))?.[1];
  if (named && hasCreds(named)) return named;
  if (named === 'LEADERSHIP' && hasCreds('ADMIN')) return 'ADMIN'; // users.ts lo kuda ide fallback
  return hasCreds('USER') ? 'USER' : undefined;
}

const SKIP_LINK = /log ?out|sign ?out|delete|remove/i;

/**
 * Waits until the page has really finished loading: no API call running and no visible change for a while.
 * 'networkidle' is not enough: it fires once per document, so after a menu click in a single-page app it
 * returns immediately and the snapshot shows the empty state ("0 projects") instead of the data.
 */
export function trackSettled(page: Page, quietMs = 1_500, maxMs = 25_000): () => Promise<void> {
  const pending = new Set<Request>();
  const isApi = (r: Request) => ['fetch', 'xhr', 'document'].includes(r.resourceType());
  page.on('request', (r) => { if (isApi(r)) pending.add(r); });
  page.on('requestfinished', (r) => pending.delete(r));
  page.on('requestfailed', (r) => pending.delete(r));
  return async () => {
    const start = Date.now();
    let quietSince = start;
    let last = '';
    while (Date.now() - start < maxMs) {
      const now = await page.locator('body').ariaSnapshot().catch(() => '');
      if (now !== last || pending.size || /\bLoading\b/i.test(now)) quietSince = Date.now();
      last = now;
      if (Date.now() - quietSince >= quietMs) return;
      await new Promise((r) => setTimeout(r, 200));
    }
    console.log(`[explorer] WARNING: page was still loading after ${maxMs / 1000}s; the snapshot may be incomplete`);
  };
}

// Opening a form is safe; pressing one of these is not
const UNSAFE_BUTTON = /\b(delete|remove|submit|save|create|update|send|export|log ?out|sign|confirm|approve|reject|archive|close|mark)\b/i;
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim();

/** Buttons whose name (two words or more) is mentioned in the test case, e.g. "+ New Action Item". */
export function formTriggers(snapshot: string, text: string): string[] {
  const hay = ` ${plain(text)} `;
  const names = [...snapshot.matchAll(/- button "([^"]+)"(?!.*\[disabled\])/g)].map((m) => m[1]);
  return [...new Set(names)]
    .filter((n) => plain(n).includes(' ') && !UNSAFE_BUTTON.test(n) && hay.includes(` ${plain(n)} `))
    .slice(0, 2);
}

/** ids / placeholders / state of the fields: not visible in an ARIA snapshot, but the most stable locators. */
const describeFields = (root: Locator) =>
  root.locator('input, select, textarea').evaluateAll((els) =>
    els.slice(0, 40).map((e) => {
      const f = e as HTMLInputElement;
      return [f.tagName.toLowerCase() + (f.id ? `#${f.id}` : ''), f.type && `type=${f.type}`, f.placeholder && `placeholder="${f.placeholder}"`,
        f.disabled && 'DISABLED', f.required && 'required'].filter(Boolean).join(' ');
    }).join('\n'));

export async function browse(o: BrowseOptions): Promise<PageCapture> {
  const base = process.env.BASE_URL;
  if (!base) throw new Error('BASE_URL is missing in .env');
  if (o.url && /^https?:/i.test(o.url) && new URL(o.url).origin !== new URL(base).origin)
    throw new Error(`--url must be on the app (${new URL(base).origin}); got ${o.url}`);

  const role = pickRole(o.prompt, o.role);
  if (role && !hasCreds(role)) throw new Error(`Set ${role}_EMAIL and ${role}_PASSWORD in .env (or use --role=none)`);

  const browser = await chromium.launch({ headless: !o.headed });
  try {
    const context = await browser.newContext({ baseURL: base, viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    const settled = trackSettled(page);

    if (role) {
      const login = new LoginPage(page);
      await login.open();
      await login.login(process.env[`${role}_EMAIL`]!, process.env[`${role}_PASSWORD`]!);
      console.log(`[explorer] logged in as ${role}`);
    }
    if (o.url) await page.goto(o.url);
    else if (!role) await page.goto('/');
    await settled();

    
    let followed: string | undefined;
    if (!o.url) {
      const first = await page.locator('body').ariaSnapshot();
      const p = o.prompt.toLowerCase();
      const candidates = [...first.matchAll(/- (link|tab|menuitem) "([^"]{3,40})"/g)]
        .map((m) => ({ role: m[1] as 'link' | 'tab' | 'menuitem', name: m[2] }))
        .filter((c) => !SKIP_LINK.test(c.name) && new RegExp(`\\b${c.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(p))
        .sort((a, b) => b.name.length - a.name.length);
      if (candidates[0]) {
        const c = candidates[0];
        await page.getByRole(c.role, { name: c.name, exact: true }).first().click();
        await settled();
        followed = `${c.role} "${c.name}"`;
        console.log(`[explorer] opened ${followed}`);
      }
    }

    const snapshot = await page.locator('body').ariaSnapshot();
    fs.mkdirSync(o.outDir, { recursive: true });
    const snapshotFile = path.join(o.outDir, `${o.slug}.snapshot.yml`);
    const screenshotFile = path.join(o.outDir, `${o.slug}.png`);
    fs.writeFileSync(snapshotFile, snapshot);
    await page.screenshot({ path: screenshotFile, fullPage: true });
    const u = new URL(page.url());
    const forms: FormCapture[] = [];
    for (const name of o.forms ? formTriggers(snapshot, o.forms) : []) {
      try {
        await page.getByRole('button', { name, exact: true }).first().click();
        await settled();
        const dialog = page.getByRole('dialog').first();
        const area = (await dialog.isVisible()) ? dialog : page.getByRole('main');
        forms.push({ trigger: name, snapshot: await area.ariaSnapshot(), fields: await describeFields(area) });
        console.log(`[explorer] opened the form "${name}"${role ? ` as ${role}` : ''}`);
        await page.goto(u.href);
        await settled();
      } catch (e: any) {
        console.log(`[explorer] could not open "${name}": ${String(e.message).split('\n')[0]}`);
      }
    }
    return { forms, url: u.pathname + u.search, title: await page.title(), role, followed, snapshot, snapshotFile, screenshotFile };
  } finally {
    await browser.close();
  }
}
