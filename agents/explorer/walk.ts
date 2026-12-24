// Walkthrough: before a script is written, the cheap model performs the test case in a real browser, one action at a time.
// The script writer then gets what REALLY happened after every click (pop-ups, messages, buttons) and has nothing to guess.
import { chromium, Browser, Locator, Page } from '@playwright/test';
import { ask, BudgetExceeded, parseJson } from '../core/llm';
import { accountPrefixes } from '../core/context';
import { rolesText } from '../core/roles';
import { compactSnapshot, fitSnapshot } from '../healer/runner';
import { LoginPage } from '../../pages/LoginPage';
import { trackSettled } from './browse';

export interface WalkResult { complete: boolean; transcript: string; notes: string; warning?: string }
export interface WalkOptions { text: string; role: string; headed?: boolean; maxSteps?: number }

interface Action {
  action: 'click' | 'fill' | 'select' | 'check' | 'press' | 'goto' | 'login' | 'done' | 'stuck';
  role?: string; name?: string; row?: string; nth?: number; value?: string; why?: string;
}

/** Test cases that only look at a page need no walkthrough. */
export const needsWalk = (text: string) =>
  /\b(click|submit|create|add|edit|update|change|confirm|deactivate|activate|delete|remove|assign|select|enter|fill|upload|save|approve|reject|post|filter|search|sort|open the|pop-?up)\b/i.test(text);

const DANGER = /\b(delete|remove|deactivate|disable|archive|revoke|reset|unassign|block|suspend)\b/i;
const REVERSE: Record<string, RegExp> = {
  deactivate: /\b(re-?)?activate\b/i, disable: /\benable\b/i, archive: /\b(unarchive|restore)\b/i, block: /\bunblock\b/i, suspend: /\b(unsuspend|resume|(re-?)?activate)\b/i,
};
const verbOf = (name = '') => name.match(DANGER)?.[1].toLowerCase();

/**
 * Destructive clicks only when the test case asks for that verb, and only on something that belongs to the tests:
 * a lower test account from .env, or a record the walkthrough typed in itself. Never the Admin / Super Admin accounts.
 */
export function guard(a: Action, target: string, text: string, all: string[], opened: Set<string>): string | undefined {
  const verb = a.action === 'click' ? verbOf(a.name) : undefined;
  // Accounts are switched off / deleted / reset only on TARGET: the others are logged in by tests at the same time
  const targetEmail = process.env.TARGET_EMAIL;
  const own = targetEmail && !/^(remove|unassign)$/.test(verb ?? '') ? all.filter((o) => !o.includes('@') || o === targetEmail) : all;
  // Switching on somebody else's account or project is a change too
  if (a.action === 'click' && /^((re-?)?activate|enable|restore|unarchive)\b/i.test(a.name ?? '') && !own.some((o) => target.toLowerCase().includes(o.toLowerCase())))
    return `"${a.name}" is only allowed on a test account or your own record. Give its row`;
  if (!verb) return undefined;
  if (!new RegExp(`\\b${verb}`, 'i').test(text)) return `"${a.name}" is not part of this test case`;
  // Confirmation button of an action that was already checked. "Deactivate Bob" is a new action, not a confirmation.
  if (opened.has(verb) && !a.row && (/^(yes|ok|confirm|proceed|continue)\b/i.test(a.name ?? '') || new RegExp(`^${verb}( (user|account|item|project|task|group))?$`, 'i').test(a.name ?? ''))) return undefined;
  const hay = target.toLowerCase();
  if (own.some((o) => hay.includes(o.toLowerCase()))) return undefined;
  return `"${a.name}" is only allowed on a test account (${accountPrefixes().filter((p) => own.includes(process.env[`${p}_EMAIL`] ?? '')).map((p) => `<${p}_EMAIL>`).join(', ')}) or on a record you created in this walkthrough. Give its row`;
}

/** What the walkthrough may save: only a new record, or one it created in this run (its name contains the run code). */
export interface Surface { form: string; editing: string; editOwned: boolean }
export function editGuard(a: Action, target: string, s: Surface, code: string): string | undefined {
  const name = a.name ?? '';
  const hint = `Other people use the existing records. Create your own first, with "AUTO ${code}" in its name, and change that one`;
  if (/^select all\b/i.test(name)) return `"${name}" would change records of other people`;
  const inList = (a.action === 'select' || a.action === 'check' || a.action === 'click') && (/^change \w+ (for|of)\b/i.test(name) || (a.action !== 'click' && !!a.row) || (a.action === 'check' && /^select\b/i.test(name)));
  if (inList && !target.includes(code)) return hint;
  if (a.action === 'click' && /^(save|update|submit)\b/i.test(name)) {
    if (s.editing && !s.editOwned) return `"${s.editing}" is not your record. ${hint}`;
    if (!s.editing && !s.form.includes(code)) return hint;
  }
  return undefined;
}

/** The form that is open for an existing record ("Edit ...", "Change ..."), and what it contains. */
async function editSurface(page: Page): Promise<{ heading: string; content: string }> {
  const h = page.getByRole('heading', { name: /^(edit|change|update)\b/i }).last();
  if (!(await h.isVisible().catch(() => false))) return { heading: '', content: '' };
  const box = h.locator('xpath=ancestor::*[.//input or .//textarea or .//select][1]');
  return { heading: (await h.innerText()).trim(), content: await box.ariaSnapshot({ timeout: 3_000 }).catch(() => '') };
}

// The model sees <LEAD_EMAIL> instead of the address and answers with the same label
const real = (s = '') => s.replace(/<(\w+_EMAIL)>/g, (all, key: string) => process.env[key] ?? all);

function locate(page: Page, a: Action): Locator {
  const scope: Page | Locator = a.row ? page.getByRole('row').filter({ hasText: real(a.row) }) : page;
  const name = real(a.name);
  const l = a.role === 'text' ? scope.getByText(name, { exact: true })
    : a.role === 'placeholder' ? scope.getByPlaceholder(name)
    : scope.getByRole((a.role ?? 'button') as Parameters<Page['getByRole']>[0], name ? { name, exact: true } : {});
  return a.nth !== undefined ? l.nth(a.nth) : l;
}

const describe = (a: Action) =>
  a.action === 'login' ? `log in as ${a.value}`
    : a.action === 'goto' ? `open ${a.value}`
    : `${a.action} ${a.role ?? 'button'} "${a.name ?? ''}"${a.row ? ` in the row "${a.row}"` : ''}${a.nth !== undefined ? ` (match ${a.nth})` : ''}${a.value ? ` with "${a.value}"` : ''}`;

const SAVES = /^(create|save|submit|add|post|update|yes|assign|confirm)\b/i;
const REFRESH_EVERY = 2_000;
const REFRESH_MAX = 30_000; // after create / save the backend may need time before the record is listed

/** Actions that only choose what is listed: after a refresh they are done again, because the page forgets them. */
const isSearch = (a: Action) => a.action === 'fill' && /search|find/i.test(a.name ?? '');
const isFilter = (a: Action) => a.action === 'select' && !a.row && /filter|sort|per page/i.test(a.name ?? '');

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
function changes(before: string, after: string): string {
  const [x, y] = [lines(before), lines(after)];
  // A row line already contains the text of its cells. Pop-ups are last on the page, so the end is always kept.
  const added = [...new Set(y.filter((l) => !x.includes(l) && !/^- (cell|columnheader)\b/.test(l)))];
  const plus = added.length > 30 ? [...added.slice(0, 14), '...', ...added.slice(-16)] : added;
  const minus = [...new Set(x.filter((l) => !y.includes(l)))].slice(0, 8);
  return [...plus.map((l) => `    + ${l}`), ...minus.map((l) => `    - gone: ${l}`)].join('\n') || '    (nothing visible changed)';
}

const SYSTEM =
  'You are a manual tester. You perform a TEST CASE in a web application, ONE action at a time, so that an engineer can automate it later from what you saw.\n' +
  'Each turn you get the page (ARIA snapshot) and what happened so far. Reply ONLY JSON for the NEXT action:\n' +
  '{"action":"click|fill|select|check|press|goto|login|done|stuck","role":"button|link|textbox|combobox|option|checkbox|radio|tab|menuitem|text|placeholder|...","name":"<exact accessible name from the snapshot>","row":"<text of the table row, when several rows have such a button>","nth":0,"value":"<text to type / option label / path / account prefix / key>","why":"<max 15 words>"}\n' +
  'Rules:\n' +
  '- Leave out fields you do not need. Names are copied exactly from the snapshot. "nth" only when told that several elements match.\n' +
  '- select = native dropdown with options in the snapshot. For other comboboxes: fill it, then click the option.\n' +
  '- login: "value" is an account prefix from ACCOUNTS. It logs out and in again. You never see or type passwords.\n' +
  '- E-mail addresses appear as labels like <LEAD_EMAIL>; use the label as it is.\n' +
  '- Follow every step of the test case, and look at each expected result. Close pop-ups with their own button (Done, Close) so the way back is seen too.\n' +
  '- If the test case changes a user account (deactivate, role, password), use TARGET. If it only needs a user, use a test account other than USER and ADMIN.\n' +
  '- NEVER change an existing record. A test case that says "open an existing item and change it" means: create one yourself first (its name contains "AUTO" and the RUN CODE), then open and change that one. Create it exactly in the starting state the test case needs.\n' +
  '- A record you cannot find is not lost. A page can have several views (buttons at the top such as "All", "Org ..."), tabs, sections and filters, and the first view often shows only your own records. Try the view for everybody, then an account with more rights. ACCOUNTS tells the real role of each account.\n' +
  '- The application may show a new or changed record late. The page is refreshed and searched again for you, up to 30 seconds; the result says so. Never create the same record a second time.\n' +
  '- After saving, open the record again and look at the saved value.\n' +
  '- Put everything back as it was before you finish (activate what you deactivated).\n' +
  '- done: every step was performed. In "why" say which expected results you saw and which you did not.\n' +
  '- stuck: the application does not allow the next step. In "why" say what is missing. Do not repeat an action that failed twice.';

export async function walkthrough(o: WalkOptions): Promise<WalkResult> {
  const base = process.env.BASE_URL!;
  const code = String(Date.now()).slice(-9); // makes everything this run creates recognisable
  const own = [code, ...accountPrefixes().filter((p) => p !== 'USER' && p !== 'ADMIN').map((p) => process.env[`${p}_EMAIL`]).filter((x): x is string => !!x)];
  const log: string[] = [];
  const opened = new Set<string>(); // destructive verbs that passed the guard
  const undo = new Set<string>(); // ... and were not reversed yet
  const tried = new Map<string, number>();
  let notes = '';
  let complete = false;
  let gaveUp = false;
  let editing = '';
  let editOwned = false;
  let trail: Action[] = []; // view, search and filters of the current page
  let dirty = false; // something is typed that a refresh would throw away
  let savedAt = 0;
  const refreshed = new Set<string>();
  let browser: Browser | undefined;

  try {
    browser = await chromium.launch({ headless: !o.headed });
    let page!: Page;
    let settled!: () => Promise<void>;
    const login = async (prefix: string) => {
      const p = prefix.toUpperCase();
      if (!process.env[`${p}_EMAIL`] || !process.env[`${p}_PASSWORD`]) throw new Error(`account ${p} is not set in .env`);
      const context = await browser!.newContext({ baseURL: base, viewport: { width: 1920, height: 1080 } });
      const next = await context.newPage();
      next.setDefaultTimeout(8_000);
      const wait = trackSettled(next, 1_000, 15_000);
      const l = new LoginPage(next);
      await l.open();
      await l.login(process.env[`${p}_EMAIL`]!, process.env[`${p}_PASSWORD`]!);
      if (page) await page.context().close();
      page = next;
      editing = '';
      settled = wait;
      trail = [];
      dirty = false;
    };
    const look = async () => compactSnapshot(await page.locator('body').ariaSnapshot(), 8, own).split('\n').filter((l) => !/^\s*- (\/url|img)\b/.test(l)).join('\n');

    /** An open form or pop-up must stay: a refresh would close it. */
    const mayRefresh = async () => !dirty && !editing && !(await page.getByRole('dialog').or(page.getByRole('alertdialog')).count()) &&
      !(await page.getByRole('button', { name: /^(cancel|done|close|save changes)$/i }).count());
    /** Refresh, choose the same view / search / filters again, look. Up to 30 s when something was just saved, else once. */
    const refreshUntil = async (id: string, there: () => Promise<boolean>, record = true): Promise<string> => {
      const patient = record && Date.now() - savedAt < 120_000; // a wrong button name does not appear by waiting
      const once = `${id}|${patient ? savedAt : 0}|${trail.map(describe).join('|')}`;
      if (refreshed.has(once) || !(await mayRefresh())) return '';
      refreshed.add(once);
      const start = Date.now();
      const from = savedAt && patient ? savedAt : start;
      for (let n = 1; ; n++) {
        await page.reload();
        await settled();
        for (const t of trail) {
          const l = locate(page, t).first();
          await (t.action === 'fill' ? l.fill(real(t.value)) : t.action === 'select' ? l.selectOption({ label: t.value ?? '' }) : l.click()).catch(() => {});
          await settled();
        }
        const ok = await there();
        const text = `${n} refresh${n > 1 ? 'es' : ''}`;
        if (ok) return `    FOUND only after ${text}, about ${Math.round((Date.now() - from) / 1000)} s${patient ? ' after saving' : ''}: the script must refresh and search again too`;
        if (!patient || Date.now() - start > REFRESH_MAX) return `    still not there after ${text} (${Math.round((Date.now() - start) / 1000)} s)`;
        await page.waitForTimeout(REFRESH_EVERY);
      }
    };

    await login(o.role);
    await settled();
    let now = await look();
    const max = o.maxSteps ?? 30;

    for (let step = 1; step <= max + 8; step++) {
      const restoring = step > max;
      if (restoring && !undo.size) break;
      const reply = await ask({
        model: process.env.AGENT_MODEL_FAST ?? '',
        light: true,
        system: SYSTEM,
        user: `TEST CASE:\n${o.text}\n\nACCOUNTS: ${accountPrefixes().filter((p) => process.env[`${p}_EMAIL`]).join(', ')} (${rolesText() || 'USER = Super Admin'}). You started as ${o.role}. RUN CODE: ${code}\n\n` +
          `SO FAR:\n${fitSnapshot(log.join('\n') || '(nothing yet)', 7000)}\n\nPAGE NOW (${new URL(page.url()).pathname}):\n${fitSnapshot(now, 9000)}\n\n` +
          (restoring ? `No steps left. ONLY reverse this now: ${[...undo].join(', ')}.` : 'Next action?'),
        maxTokens: 3000,
      });
      let a: Action;
      try {
        a = parseJson<Action>(reply);
      } catch {
        log.push(`${step}. (unreadable answer, ask again)`);
        continue;
      }
      if (a.action === 'done' || a.action === 'stuck') {
        if (undo.size) {
          log.push(`${step}. NOT ACCEPTED: first reverse what you did: ${[...undo].join(', ')}`);
          continue;
        }
        if (a.action === 'stuck' && !gaveUp && step < max - 3) {
          gaveUp = true;
          log.push(`${step}. NOT ACCEPTED YET ("${a.why ?? ''}"): first try the other views, tabs and filters of this page, then another account that has more rights`);
          continue;
        }
        complete = a.action === 'done';
        notes = a.why ?? '';
        break;
      }

      if (a.action === 'fill' && /^AUTO\b/i.test(a.value ?? '') && !a.value!.includes(code)) a.value = a.value!.replace(/^AUTO\s*/i, `AUTO ${code} `).trim();
      const what = describe(a);
      const key = `${what}|${now.length}`;
      tried.set(key, (tried.get(key) ?? 0) + 1);
      if (tried.get(key)! > 2) {
        notes = `repeated "${what}" without progress`;
        if (!undo.size) break;
      }
      let result: string;
      let waited = '';
      const pathBefore = new URL(page.url()).pathname;
      const pageBefore = now;
      try {
        if (a.action === 'login') {
          await login(a.value ?? '');
        } else if (a.action === 'goto') {
          const url = new URL(a.value ?? '/', base);
          if (url.origin !== new URL(base).origin) throw new Error('only pages of this application');
          await page.goto(url.href);
          trail = [];
          dirty = false;
        } else {
          const target = locate(page, a);
          await target.first().waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
          let n = await target.count();
          if (!n) {
            waited = await refreshUntil(what, async () => (await target.count()) > 0, /\d{3,}/.test(`${a.name ?? ''} ${a.row ?? ''}`));
            n = await target.count();
          }
          if (n !== 1) throw new Error(n ? `${n} elements match, add "row" or "nth"` : `no such element on the page now${waited ? `,${waited.trim().replace(/^still not there/, ' not even')}` : ''}`);
          const around = `${real(a.row)} ${a.row ? await page.getByRole('row').filter({ hasText: real(a.row) }).first().innerText().catch(() => '') : ''} ${real(a.name)}`;
          const form = a.action === 'click' && /^(save|update|submit)\b/i.test(a.name ?? '')
            ? await target.locator('xpath=ancestor::*[.//input or .//textarea or .//select][1]').ariaSnapshot({ timeout: 3_000 }).catch(() => '') : '';
          const refused = guard(a, around, o.text, own, opened) ?? editGuard(a, around, { form, editing, editOwned }, code);
          if (refused) throw new Error(`REFUSED: ${refused}`);
          if (a.action === 'click') await target.click();
          else if (a.action === 'fill') {
            await target.fill(real(a.value));
          } else if (a.action === 'select') await target.selectOption({ label: a.value ?? '' });
          else if (a.action === 'check') await target.check();
          else if (a.action === 'press') await target.press(a.value ?? 'Enter');
          if (a.action === 'click' && SAVES.test(a.name ?? '')) {
            savedAt = Date.now();
            dirty = false;
          } else if (a.action === 'click' && /^(cancel|close|done|discard)\b/i.test(a.name ?? '')) dirty = false;
          else if ((a.action === 'fill' && !isSearch(a)) || (a.action === 'select' && !isFilter(a) && !a.row) || (a.action === 'check' && !a.row)) dirty = true;
          const verb = a.action === 'click' ? verbOf(a.name) : undefined;
          if (verb) {
            opened.add(verb);
            if (REVERSE[verb]) undo.add(verb);
          } else if (a.action === 'click') {
            for (const v of undo) if (REVERSE[v].test(a.name ?? '')) reversed.add(v);
          }
        }
        // Messages can disappear quickly: look right after the action and again when the page is quiet
        await page.waitForTimeout(350);
        const early = await look().catch(() => now);
        await settled();
        if (new URL(page.url()).pathname !== pathBefore) trail = [];
        else if (isSearch(a) || isFilter(a)) trail = [...trail.filter((t) => t.action !== a.action || t.name !== a.name), a];
        // A view button ("Org Dashboard [pressed]") or tab
        else if (a.action === 'click' && !a.row && !lines(pageBefore).some((l) => pressed(l, a.name)) && lines(await look()).some((l) => pressed(l, a.name))) trail.push(a);
        if (isSearch(a) && a.value) {
          const hit = page.getByRole('row').or(page.getByRole('link')).or(page.getByRole('button')).or(page.getByRole('listitem')).filter({ hasText: real(a.value) });
          const there = async () => (await hit.count()) > 0;
          if (!(await there())) waited = await refreshUntil(what, there);
        }
        const after = await look();
        const flash = lines(early).filter((l) => !lines(after).includes(l) && !lines(now).includes(l) && !/loading/i.test(l)).slice(0, 6);
        result = changes(now, after) + (flash.length ? `\n    shown only for a moment: ${flash.join(' | ')}` : '') + (waited ? `\n${waited}` : '');
        now = after;
        // Whose record is open is decided when the form opens, before anything is typed into it
        const surface = await editSurface(page);
        if (surface.heading !== editing) {
          editing = surface.heading;
          editOwned = surface.content.includes(code);
        }
        // Only the application's own words prove that it was put back, not the click
        for (const v of [...reversed]) if (backToNormal(v, now, result)) { undo.delete(v); reversed.delete(v); }
      } catch (e: any) {
        result = `    FAILED: ${String(e.message).split('\n')[0].slice(0, 220)}`;
        now = await look().catch(() => now);
      }
      log.push(`${step}. ${what}${a.why ? `   (${a.why})` : ''}\n${result}`);
      console.log(`[walk] ${step}. ${what}${/^\s*FAILED/.test(result) ? ` -> ${result.trim()}` : waited ? ` -> ${waited.trim()}` : ''}`);
    }
  } catch (e: any) {
    notes = `stopped: ${String(e.message).split('\n')[0]}`;
    if (!(e instanceof BudgetExceeded)) console.log(`[walk] ${notes}`);
  } finally {
    await browser?.close();
  }
  const warning = undo.size ? `The walkthrough could not confirm that this was reversed: ${[...undo].join(', ')}. Please check the test account in the application.` : undefined;
  return { complete, transcript: log.join('\n'), notes, warning };
}

const pressed = (line: string, name = '') => /\[(pressed|selected)\]/.test(line) && line.startsWith('- ') && line.includes(`"${name}"`);

const reversed = new Set<string>();
/** "Hothri has been activated." or the row offering Deactivate again. */
function backToNormal(verb: string, page: string, change: string): boolean {
  const done: Record<string, RegExp> = { deactivate: /\b(re-?)?activated\b/i, disable: /\benabled\b/i, archive: /\b(restored|unarchived)\b/i, block: /\bunblocked\b/i, suspend: /\b(resumed|(re-?)?activated)\b/i };
  const plus = change.split('\n').filter((l) => /^\s*\+|shown only/.test(l)).join('\n').replace(/\bdeactivated\b/gi, '');
  return done[verb].test(plus) || new RegExp(`\\+ - button "${verb}\\b`, 'i').test(change);
}
