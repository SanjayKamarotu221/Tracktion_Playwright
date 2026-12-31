
import fs from 'fs';
import path from 'path';
import { ask, assertLlmConfig, containsSecret, parseJson, redact } from '../core/llm';
import { accountPrefixes, frameworkDigest, unknownAccounts } from '../core/context';
import { rolesText } from '../core/roles';
import { LATE_RECORDS } from '../core/context';
import { Allow, Patch, Transaction } from '../core/patch';
import { run } from '../core/shell';
import { checkTs } from '../doctor/checks';
import { compactSnapshot, fitSnapshot, printSkips, runTests, RunResult } from '../healer/runner';
import { browse, PageCapture } from './browse';
import { needsWalk, walkthrough, WalkResult } from './walk';

export interface ExplorerOptions {
  root?: string;
  prompt: string;
  apply?: boolean;
  role?: string;
  url?: string;
  run?: boolean; 
  fresh?: boolean; 
  headed?: boolean;
  project?: string;
  captureOnly?: boolean; // only snapshot + screenshot, no LLM
  walk?: boolean; // perform the test case in the browser first (cheap model)
  roles?: string[]; // every account in the test case: the page can be different for each
  feedback?: string; // why the previous proposal was rejected (retry in --auto)
  scenario?: { id: string; text: string; specPath: string; navigation?: string; story?: boolean }; // test case from Excel, or a pasted story
}

export interface ExplorerResult {
  status: 'applied' | 'rejected' | 'question' | 'none'; // rejected = the proposal was not usable, question = the test case is unclear; nothing changed
  why?: string;
  specs?: string[];
  run?: RunResult;
}

interface NewFile { path: string; content: string }
interface Proposal {
  prompt: string;
  scenario?: string; // Excel text the proposal was made from
  createdAt: string;
  page?: { url: string; title: string; role?: string };
  plan: string;
  questions?: string[]; // unclear test case: a person must answer first
  notCovered?: string[]; // expected results the script does not check
  newFiles: NewFile[];
  patches: Patch[];
}

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '') || 'explore';

const read = (root: string, rel: string) => {
  const p = path.join(root, rel);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
};


export function relevantPages(root: string, prompt: string, url: string): string[] {
  const dir = path.join(root, 'pages');
  if (!fs.existsSync(dir)) return [];
  const hay = `${prompt} ${url}`.toLowerCase();
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && f !== 'BasePage.ts')
    .map((f) => {
      const raw = f.replace(/\.ts$/, '').replace(/Page$|Popup$|Pop$/i, ''); // "NewActionItem"
      const stem = raw.toLowerCase(); // "newactionitem"
      const words = raw.split(/(?=[A-Z])/).join(' ').toLowerCase(); // "new action item"
      return { f, hit: hay.includes(stem) || hay.includes(words) || hay.includes(stem.replace(/s$/, '')) };
    })
    .filter((x) => x.hit)
    .slice(0, 2)
    .map((x) => `pages/${x.f}`);
}

const compactForm = (f: { trigger: string; snapshot: string; fields: string }) =>
  `FORM opened by button "${f.trigger}":\n${compactSnapshot(f.snapshot)}\nFIELDS (id, placeholder, state):\n${f.fields}`;

/** Only what differs from the first role, so five roles cost little more than one. */
function roleDifferences(base: PageCapture, others: PageCapture[]): string {
  const diff = (a: string, b: string, skipData: boolean) => {
    const lines = (s: string) => compactSnapshot(s).split('\n').map((l) => l.trim()).filter((l) => l && !(skipData && /\d/.test(l)));
    const [x, y] = [lines(a), lines(b)];
    return [...x.filter((l) => !y.includes(l)).map((l) => `  - only ${base.role}: ${l}`), ...y.filter((l) => !x.includes(l)).map((l) => `  + only here: ${l}`)].join('\n').slice(0, 1800);
  };
  return others.map((c) => {
    const parts = [`page:\n${diff(base.snapshot, c.snapshot, true) || '  same'}`];
    for (const f of base.forms) {
      const g = c.forms.find((x) => x.trigger === f.trigger);
      parts.push(g ? `form "${f.trigger}":\n${diff(`${f.snapshot}\n${f.fields}`, `${g.snapshot}\n${g.fields}`, false) || '  same'}` : `form "${f.trigger}": NOT available for this role`);
    }
    return `### ${c.role} compared with ${base.role}\n${parts.join('\n')}`;
  }).join('\n');
}

/** Performs the test case once per run (cheap model) and keeps what it saw. */
export async function observe(slug: string, about: string, role: string, outDir: string, headed?: boolean): Promise<WalkResult | undefined> {
  const id = slug.toLowerCase();
  if (walks.has(id) || !needsWalk(about)) return walks.get(id);
  console.log('[explorer] performing the test case in the browser first, to see what really happens ...');
  const w = await walkthrough({ text: about, role, headed });
  walks.set(id, w);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${id}.walk.md`), redact(`# ${id}\n\n${w.transcript}\n\nFinished: ${w.complete}. ${w.notes}\n`));
  console.log(`[explorer] walkthrough ${w.complete ? 'finished' : 'NOT finished'}: ${w.notes}`);
  if (w.warning) console.log(`[explorer] WARNING: ${w.warning}`);
  return w;
}

const texts = (x: unknown): string[] => (Array.isArray(x) ? x.map((t) => String(t).trim()).filter((t) => t && !/^(none|n\/a|-)\.?$/i.test(t)) : []);

const COVERAGE = path.join('agents', 'output', 'coverage.json');
const coverage = (root: string): Record<string, string[] | null> => {
  try { return JSON.parse(fs.readFileSync(path.join(root, COVERAGE), 'utf8')); } catch { return {}; }
};
/** Remembered per spec, so it works for Excel cases, stories and free prompts, and in later runs too. */
function recordCoverage(root: string, specs: string[], notCovered?: string[]) {
  if (!specs.length) return;
  fs.mkdirSync(path.join(root, path.dirname(COVERAGE)), { recursive: true });
  fs.writeFileSync(path.join(root, COVERAGE), JSON.stringify({ ...coverage(root), ...Object.fromEntries(specs.map((s) => [s, notCovered ?? null])) }, null, 2));
}
/** What a script does not check, as its writer said. null = written by the agent, but not said; undefined = not known (older or hand-written). */
export const notCoveredOf = (spec: string, root = process.cwd()): string[] | null | undefined => coverage(root)[spec.replace(/:\d+$/, '').replace(/\\/g, '/')];

async function propose(root: string, o: ExplorerOptions, cap: PageCapture, others: PageCapture[], walk?: WalkResult): Promise<Proposal> {
  const request = o.scenario
    ? `${o.prompt}\n\n${o.scenario.story ? 'USER STORY (every acceptance criterion / described behaviour is an expected result: check each one, for each role it names; several tests in the spec are fine; what cannot be checked goes in "notCovered"; a criterion that can be understood in two ways goes in "questions")' : 'TEST CASE FROM EXCEL (automate exactly these steps and expected results; anything that cannot be automated from this page goes in the plan as "Not covered")'}:\n${o.scenario.text}\n` +
      `Put the spec in exactly ${o.scenario.specPath} (fixtures import: '../../fixtures/test-fixtures', users import: '../../test-data/users') and start the test title with "${o.scenario.id}: ".`
    : o.prompt;
  const pages = relevantPages(root, request, cap.url);
  const system =
    'You are a senior Playwright test engineer extending an EXISTING Page-Object-Model framework. From the FRAMEWORK summary, ' +
    'the CURRENT PAGE snapshot (ARIA) and the REQUEST, produce (1) a concise markdown test plan and (2) the code to automate it.\n' +
    'HARD RULES (code that breaks them is rejected):\n' +
    "- Specs go in tests/<kebab-name>.spec.ts (a NEW file) and import { test, expect } from '../fixtures/test-fixtures' (correct relative path). Never import test from '@playwright/test' in a spec.\n" +
    '- Specs contain NO locators: no page.locator / page.getBy* / xpath. Specs only call page-object methods via fixtures.\n' +
    '- Reuse existing page classes, methods and fixtures first. Add missing locators/methods to an existing page with a patch. ' +
    'Create a new page class (pages/<Name>Page.ts, extends BasePage from "./BasePage", locators as readonly fields) ONLY for a page that has no class, ' +
    'and register it in fixtures/test-fixtures.ts with patches (import, type Pages entry, fixture).\n' +
    "- Credentials only from test-data/users.ts exports; guard optional accounts with test.skip(!hasCredentials('PREFIX'), '...').\n" +
    '- Locators must use names that appear in the PAGE snapshot. Prefer getByRole/getByLabel/getByText. A text name of a button, link, menuitem, tab, option, checkbox or radio ALWAYS has exact: true. Look for a button of a dialog inside the dialog.\n' +
    '- Verifications live in page methods named verify*, using web-first assertions (await expect(locator).toBeVisible()...). No waitForTimeout.\n' +
    '- A test must really prove the expected result. If the page or request lacks the information to prove it, write that in the plan as "Not covered"; never write a weaker check that always passes.\n' +
    '- OBSERVED WALKTHROUGH is the truth about what happens after each click: use its names, messages, pop-ups and closing buttons (Done, Close) exactly. A name that starts with other text there is not exact. Lines marked FAILED did not work, do not copy them.\n' +
    '- Data that a test changes (status, role, assignment) is put back in test.afterEach (it signs in again, opens the page again and works from any state). Tests that change a USER ACCOUNT (status, role, password, profile) use only TARGET (targetUser): every other account is logged in by other tests at the same time. Use test.describe.configure({ mode: "serial" }) for them.\n' +
    '- A test that EDITS a record creates its own record first (unique name with Date.now()) through existing page methods, and edits that one. Never pick an existing record from a list: other people use it, and after a few runs none is left.\n' +
    '- A page can have several views (for example a personal one and one for the whole organisation) and the first often shows only own records. Open the view, with the account, in which the walkthrough really found the record. ACCOUNT ROLES are facts read from the application.\n' +
    `- ${LATE_RECORDS}\n` +
    '- Each assertion must come from an expected result or from something observed. Do not add assertions about details nobody saw.\n' +
    '- ROLE DIFFERENCES are real: when a form differs for a role (extra required field, disabled field, other placeholder), handle it explicitly in the role table. Never assume all roles see the same page.\n' +
    '- Prefer a stable id from FIELDS over a name that comes from a placeholder: placeholders change with state and role.\n' +
    "- Account prefixes: only those listed under ACCOUNT PREFIXES. Do not invent environment variables: read expected data from the UI, or list it as Not covered.\n" +
    '- The app is remote and sometimes slow: the test timeout is 60 s. Do not pass timeouts to login; for tests that open many pages use test.describe.configure({ timeout: 120_000 }).\n' +
    '- Wait for real data before checking (lists show "0 ..." or skeletons while loading).\n' +
    '- Tests independent (fullyParallel). Do not create destructive steps (delete/remove) unless the request asks for them. The only exception is the cleanup of records this test created itself, found by their exact unique name.\n' +
    '- "questions": only when a step, expected result, role or business rule is unclear, the answer changes what the test must check, and neither the page, the walkthrough nor ACCOUNT ROLES answers it. Then leave newFiles and patches empty. Never ask about locators or code. Otherwise [].\n' +
    '- "notCovered": every step or expected result of the test case that the script does not really check, with the reason. [] only when everything is checked. Be honest: the result is reported as PARTLY DONE.\n' +
    '- Patches: "old" copied EXACTLY from the EXISTING CODE shown, unique in that file; to add members to a class, use the last method\'s closing lines + the class closing brace as "old". Never change existing assertions.\n' +
    'Reply ONLY JSON: {"plan":"<markdown>","questions":["..."],"notCovered":["..."],"newFiles":[{"path":"...","content":"..."}],"patches":[{"file":"...","old":"...","new":"..."}]}';
  const code = ['fixtures/test-fixtures.ts', 'pages/BasePage.ts', ...pages]
    .map((rel) => `===== ${rel}\n${read(root, rel)}`)
    .join('\n');
  const user =
    `FRAMEWORK:\n${frameworkDigest(root)}\n${rolesText() ? `ACCOUNT ROLES: ${rolesText()}\n` : ''}\nEXISTING CODE:\n${code}\n\n` +
    `CURRENT PAGE: ${cap.url} | title "${cap.title}" | logged in as ${cap.role ?? '(not logged in)'}${cap.followed ? ` | reached by clicking ${cap.followed}` : ''}\n` +
    `PAGE SNAPSHOT:\n${compactSnapshot(cap.snapshot).slice(0, 12000)}\n\n` +
    (cap.forms.length ? `${cap.forms.map(compactForm).join('\n\n').slice(0, 9000)}\n\n` : '') +
    (others.length ? `ROLE DIFFERENCES:\n${roleDifferences(cap, others)}\n\n` : '') +
    (walk?.transcript
      ? `OBSERVED WALKTHROUGH (a tester performed the test case in the real application; + = appeared, gone = disappeared${walk.complete ? '' : '; it was NOT finished'}):\n${fitSnapshot(walk.transcript, 14000)}\nTESTER NOTES: ${walk.notes}\n\n`
      : '') +
    `REQUEST: ${request}` +
    (o.feedback ? `\n\nYOUR PREVIOUS PROPOSAL DID NOT WORK and was taken back. Fix the cause and reply with the complete JSON again. Never weaken or drop an expected result to make it pass:\n${o.feedback}` : '');
  const reply = await ask({ model: process.env.AGENT_MODEL_CODE ?? '', system, user, maxTokens: 16_000, temperature: 0.2 });
  const p = parseJson<Partial<Proposal>>(reply);
  return {
    prompt: o.prompt,
    scenario: o.scenario?.text,
    createdAt: new Date().toISOString(),
    page: { url: cap.url, title: cap.title, role: cap.role },
    plan: String(p.plan ?? ''),
    questions: texts(p.questions),
    notCovered: Array.isArray(p.notCovered) ? texts(p.notCovered) : undefined, // undefined = the AI did not say
    newFiles: Array.isArray(p.newFiles) ? p.newFiles.filter((f) => f && f.path && typeof f.content === 'string') : [],
    patches: Array.isArray(p.patches) ? p.patches.filter((x) => x && x.file) : [],
  };
}


/** Clickable elements looked up by a text name without exact: true. A regex name is a choice of the writer and is left alone. */
export function looseNames(content: string): string[] {
  const flat = content.replace(/\$\{[^{}]*\}/g, '$'); // `${title}` has braces of its own
  return [...flat.matchAll(/getByRole\(\s*(['"])(?:button|link|menuitem|tab|option|checkbox|radio)\1\s*,\s*\{(?![^{}]*\bexact:\s*true)[^{}]*?\bname:\s*['"`][^{}]*\}/g)].map((m) => m[0].replace(/\s+/g, ' '));
}

export function ruleProblems(rel: string, content: string): string[] {
  const out: string[] = [];
  if (containsSecret(content)) out.push(`${rel}: contains a value from .env (hardcoded credential/URL)`);
  if (/waitForTimeout\s*\(/.test(content)) out.push(`${rel}: uses waitForTimeout`);
  // One entry per place: the healer compares the number before and after its change
  const each = (re: RegExp, why: string) => { for (const m of content.matchAll(re)) out.push(`${rel}: ${why}: ${m[0].slice(0, 80)}`); };
  each(/\bforce:\s*true/g, 'force: true hides a real problem');
  each(/\blocator\(\s*['"`](?:xpath=|\(*\.{0,2}\/\/)[^)]*/g, 'XPath locator, use getByRole / getByLabel or a stable id');
  each(/\bcatch\s*(?:\([^)]*\)\s*)?\{\s*\}|\.catch\(\s*\(\w*\)\s*=>\s*(?:\{\s*\}|undefined|null)\s*\)/g, 'empty catch hides a failure');
  looseNames(content).forEach((l) => out.push(`${rel}: name without exact: true also matches longer names (a list item titled "... create ..."), add exact: true: ${l.slice(0, 100)}`));
  if (rel.endsWith('.spec.ts')) {
    each(/\b(?:test|describe)\.only\b/g, 'only would switch off all other tests');
    each(/\b(?:re)?(?:de)?(?:activate|disable|suspend|changeRole|changePassword|setPassword|resetPassword)\w*\([^;]*?\b(?:adminUser|superAdminUser|validUser|managerUser|leadUser|leadershipUser|employeeUser)\b/gi, 'changes an account other tests log in with, use targetUser');
    if (!/from\s+['"](\.\.\/)+fixtures\/test-fixtures['"]/.test(content)) out.push(`${rel}: must import test from fixtures/test-fixtures`);
    if (/import\s*\{[^}]*\btest\b[^}]*\}\s*from\s*['"]@playwright\/test['"]/.test(content))
      out.push(`${rel}: imports test from @playwright/test directly`);
    const unknown = unknownAccounts(content);
    if (unknown.length) out.push(`${rel}: account prefix ${unknown.join(', ')} does not exist, the test would always be skipped. Valid: ${accountPrefixes().join(', ')} (USER = Super Admin)`);
    const missing = [...content.matchAll(/process\.env\.(\w+)/g)].map((m) => m[1]).filter((k) => !process.env[k]);
    if (missing.length) out.push(`${rel}: uses ${[...new Set(missing)].join(', ')}, which is not set in .env, so the test could not run. Read the data from the UI, or list it as Not covered`);
    if (/\bpage\s*\.\s*(locator|getBy\w+|\$\$?)\s*\(|xpath=|\/\/\w+\[@/.test(content)) out.push(`${rel}: has locators in the spec (must live in pages/)`);
  }
  return out;
}

const NEW_FILE_ALLOW: Allow = (rel) =>
  (/^pages\/[A-Za-z0-9_]+\.ts$/.test(rel)) || (/^tests\/[\w./-]+\.spec\.ts$/.test(rel) && !rel.includes('..'));
const PATCH_ALLOW: Allow = (rel) => /^pages\/[A-Za-z0-9_]+\.ts$/.test(rel) || rel === 'fixtures/test-fixtures.ts';

// One run can propose several times (--auto): keep one browser capture and one plan file for all attempts
const captures = new Map<string, PageCapture[]>();
const walks = new Map<string, WalkResult>();
/** What the walkthrough of this test case saw, for the healer. */
export const walkOf = (id: string) => walks.get(id.toLowerCase())?.transcript ?? '';
const planFiles = new Map<string, string>();

function writePlan(root: string, slug: string, prop: Proposal): string {
  const dir = path.join(root, 'test-plans');
  fs.mkdirSync(dir, { recursive: true });
  const body = `${prop.plan.trim()}\n\n---\n_Generated by agents/explorer for: "${prop.prompt}"${prop.page ? ` (page ${prop.page.url}, role ${prop.page.role ?? 'none'})` : ''}_\n`;
  const mine = planFiles.get(slug);
  if (mine) {
    fs.writeFileSync(path.join(root, mine), body);
    return mine;
  }
  let rel = `test-plans/${slug}.md`;
  for (let i = 2; fs.existsSync(path.join(root, rel)); i++) {
    if (fs.readFileSync(path.join(root, rel), 'utf8') === body) return rel; // same plan already saved
    rel = `test-plans/${slug}-${i}.md`;
  }
  fs.writeFileSync(path.join(root, rel), body);
  planFiles.set(slug, rel);
  return rel;
}

export async function explorer(o: ExplorerOptions): Promise<ExplorerResult> {
  const root = o.root ?? process.cwd();
  const slug = o.scenario ? o.scenario.id.toLowerCase() : slugify(o.prompt);
  const outDir = path.join(root, 'agents', 'output');
  const proposalFile = path.join(outDir, `${slug}.proposal.json`);
  const relProposal = path.relative(root, proposalFile).replace(/\\/g, '/');

  const look = (role: string | undefined, name: string) =>
    browse({ prompt: o.scenario?.navigation ?? (o.scenario ? o.scenario.text : o.prompt), role, url: o.url, headed: o.headed, outDir, slug: name, forms: o.scenario?.text ?? o.prompt });
  const capture = async (): Promise<PageCapture[]> => {
    const cap = await look(o.role, slug);
    console.log(`[explorer] captured ${cap.url} ("${cap.title}")`);
    console.log(`[explorer] page snapshot: ${path.relative(root, cap.snapshotFile).replace(/\\/g, '/')}`);
    console.log(`[explorer] screenshot: ${path.relative(root, cap.screenshotFile).replace(/\\/g, '/')}`);
    const all = [cap];
    // Two at a time: the QA backend starts dropping calls when more users log in together
    const rest = (o.roles ?? []).filter((r) => r !== cap.role && r !== 'NONE');
    for (let i = 0; i < rest.length; i += 2) {
      const got = await Promise.all(rest.slice(i, i + 2).map((r) =>
        look(r, `${slug}-${r.toLowerCase()}`).catch((e) => { console.log(`[explorer] ${r} not captured: ${String(e.message).split('\n')[0]}`); return undefined; })));
      all.push(...(got.filter(Boolean) as PageCapture[]));
    }
    return all;
  };
  if (o.captureOnly) {
    await capture();
    return { status: 'none' };
  }
  if (o.scenario && fs.existsSync(path.join(root, o.scenario.specPath))) {
    console.log(`[explorer] ${o.scenario.specPath} already exists (never overwritten). To repair it: npx tsx agents/manager.ts "heal ${o.scenario.id}"`);
    return { status: 'none' };
  }

  let prop: Proposal;
  if (!(o.apply && !o.fresh && fs.existsSync(proposalFile))) assertLlmConfig('code'); // fail fast, before opening the browser
  if (o.apply && !o.fresh && fs.existsSync(proposalFile)) {
    prop = JSON.parse(fs.readFileSync(proposalFile, 'utf8'));
    if (o.scenario && prop.scenario !== o.scenario.text)
      throw new Error(`${o.scenario.id} changed after ${relProposal} was made. Add --fresh to generate it again.`);
    if (prop.prompt !== o.prompt)
      throw new Error(`The request changed after ${relProposal} was made. Add --fresh to generate it again.`);
    console.log(`[explorer] using saved proposal ${relProposal} (no new LLM call; add --fresh to regenerate)`);
  } else {
    const caps = captures.get(slug) ?? (await capture());
    captures.set(slug, caps);
    const about = o.scenario?.text ?? o.prompt;
    if (o.walk) await observe(slug, about, caps[0].role ?? 'USER', outDir, o.headed);
    prop = await propose(root, o, caps[0], caps.slice(1), walks.get(slug));
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(proposalFile, JSON.stringify(prop, null, 2));
  }

  if (prop.plan.trim()) console.log(`[explorer] test plan -> ${writePlan(root, slug, prop)}`);
  if (prop.questions?.length) {
    prop.questions.forEach((q) => console.log(`[explorer] QUESTION: ${redact(q)}`));
    return { status: 'question', why: prop.questions.join('\n') };
  }
  prop.notCovered?.forEach((n) => console.log(`[explorer] not covered: ${redact(n)}`));
  console.log(`[explorer] proposal: ${prop.newFiles.length} new file(s), ${prop.patches.length} patch(es)`);
  prop.newFiles.forEach((f) => console.log(`   + ${f.path}`));
  prop.patches.forEach((p) => console.log(`   ~ ${p.file}`));

  const problems = [
    ...prop.newFiles.flatMap((f) => ruleProblems(f.path.replace(/\\/g, '/'), f.content)),
    // Only the lines a patch adds: old code around them is not the fault of this proposal
    ...prop.patches.flatMap((p) => {
      const old = new Set((p.old ?? '').split(/\r?\n/).map((l) => l.trim()));
      return ruleProblems(p.file.replace(/\\/g, '/'), (p.new ?? '').split(/\r?\n/).filter((l) => !old.has(l.trim())).join('\n'));
    }),
  ];
  if (o.scenario) {
    const specs = prop.newFiles.filter((f) => f.path.endsWith('.spec.ts'));
    if (specs.length !== 1 || specs[0].path.replace(/\\/g, '/') !== o.scenario.specPath) problems.push(`expected exactly one spec: ${o.scenario.specPath}`);
    else if (!specs[0].content.includes(o.scenario.id)) problems.push(`${o.scenario.specPath}: test title must contain ${o.scenario.id}`);
  }
  problems.forEach((p) => console.log(`[explorer] RULE: ${p}`));

  if (!o.apply) {
    console.log(`[explorer] DRY RUN: code files not changed. Review ${relProposal}, then run the same command with --apply.`);
    return { status: 'none' };
  }
  if (problems.length) {
    console.log('[explorer] Proposal breaks framework rules, NOT applied. Run again with --apply --fresh to regenerate.');
    return { status: 'rejected', why: problems.join('\n') };
  }
  if (!prop.newFiles.length && !prop.patches.length) {
    console.log('[explorer] Proposal has no code to apply.');
    return { status: 'none', why: 'the AI proposed no code; read the test plan for the reason' };
  }

  const baselineTs = checkTs(root).length;
  const tx = new Transaction(root);
  const fail = (why: string, detail = ''): ExplorerResult => {
    tx.rollback();
    console.log(`[explorer] ${why} ROLLED BACK (nothing changed). Try --apply --fresh, or fix by hand from ${relProposal}.`);
    return { status: 'rejected', why: `${why}\n${detail}`.trim() };
  };

  for (const f of prop.newFiles) {
    const r = tx.create(f.path, f.content, NEW_FILE_ALLOW);
    if (!r.ok) return fail(`Cannot create ${f.path}: ${r.why}.`);
    console.log(`[explorer] CREATED ${f.path}`);
  }
  for (const p of prop.patches) {
    const r = tx.patch(p, PATCH_ALLOW, { protectAssertions: true });
    if (!r.ok) return fail(`Patch rejected: ${r.why}.`);
    console.log(`[explorer] PATCHED ${p.file}`);
  }

  const ts = checkTs(root);
  if (ts.length > baselineTs) {
    ts.slice(0, 8).forEach((i) => console.log(`   - ${i.file}:${i.line} ${i.code}: ${i.message.split('\n')[0]}`));
    return fail('Generated code has TypeScript errors.', ts.slice(0, 8).map((i) => `${i.file}:${i.line} ${i.code}: ${i.message}`).join('\n'));
  }
  const specs = prop.newFiles.map((f) => f.path.replace(/\\/g, '/')).filter((p) => p.endsWith('.spec.ts'));
  if (specs.length) {
    const list = run(`npx playwright test ${specs.join(' ')} --list --project=${o.project ?? 'chromium'}`, root);
    if (list.code !== 0) {
      console.log(list.out.split(/\r?\n/).slice(0, 12).join('\n'));
      return fail('Playwright cannot load the new spec.', list.out.slice(0, 1500));
    }
    console.log(`[explorer] ${list.out.match(/Total: .*/)?.[0] ?? 'spec loads OK'}`);
  }
  recordCoverage(root, specs, prop.notCovered);
  console.log(`[explorer] Applied: ${tx.files.join(', ')}`);

  let result: RunResult | undefined;
  if (o.run && specs.length) {
    const res = result = runTests(root, specs, o.project ?? 'chromium');
    if (!res.ok) console.log(`[explorer] run failed to start:\n${res.loadError}`);
    else {
      console.log(`[explorer] first run: passed=${res.passed} failed=${res.failed} skipped=${res.skipped}`);
      printSkips(res);
      res.failures.forEach((f) => console.log(`   - [${f.kind}] ${f.title}: ${f.message.split('\n')[0].slice(0, 140)}`));
      if (res.failed) console.log(`[explorer] Code is kept. By hand: for locator failures try: npx tsx agents/manager.ts "heal ${specs[0]}" --apply`);
    }
  } else if (specs.length) {
    console.log(`[explorer] Next: npx playwright test ${specs.join(' ')} --project=chromium   (or add --run)`);
  }
  return { status: 'applied', specs, run: result };
}
