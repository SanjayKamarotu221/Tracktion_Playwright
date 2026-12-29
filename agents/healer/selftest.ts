// Free check of the healer itself: npm run agent:selftest
// Breaks small offline pages in many ways, in a temporary folder with a space in its name. No QA app, no real AI, no cost.
import { spawn } from 'child_process';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';

/** Independent parts, each in its own process and folder, side by side. */
const PARTS = ['find', 'more', 'trick', 'wrong', 'rules'];
const part = process.argv[2];

const project = process.cwd();
const root = path.join(os.tmpdir(), `healer self test ${process.pid}`);
const put = (rel: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
};
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

let bad = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${name}${ok ? '' : `   ${detail}`}`);
  if (!ok) bad++;
};

const filler = (n: number) => Array.from({ length: n }, (_, i) => `  async filler${i}() {\n    return ${i};\n  }\n`).join('\n');
const DEMO = `import { expect, Locator, Page } from '@playwright/test';

/**
 * Demo page. The first field is a trap: it shares its text with the dialog below.
 */
export class DemoPage {
  readonly trap = this.page.getByRole('button', { name: '+ New Action Item' });
  readonly save = this.page.getByRole('button', { name: 'Save it' }); // HERE-field
  readonly late: Locator;

  constructor(private readonly page: Page) {
    this.late = page.getByRole('button', { name: 'Old name' }); // SET-late
  }

${filler(90)}
  async twoButtons() {
    const dialog = this.page.getByRole('dialog', { name: 'New Action Item', exact: true });
    await dialog.getByRole('button', { name: 'Add', exact: true }).click(); // HERE-inline
  }

${filler(30).replace(/filler/g, 'more')}
  async field() {
    await this.save.click();
  }

  async constructorField() {
    await this.late.click(); // USE-late
  }

  async chain() {
    await this.page
      .getByRole('dialog', { name: 'New Action Item', exact: true })
      .getByRole('textbox', { name: 'Missing box' })
      .fill('x'); // HERE-chain
  }

  private row(name: string) {
    return this.page.getByRole('row', { name }); // SHOWN-helper
  }

  async helper() {
    await this.row('Nobody').click(); // HERE-helper
  }

  async message() {
    await expect(this.page.getByText('Not there'), 'my own message').toBeVisible(); // HERE-message
  }

  async choose(name: string) {
    await expect.poll(() => this.page.locator('option').allTextContents(), { message: 'my own message' }).toContain(name); // HERE-choose
  }

  async wrongValue() {
    await expect(this.page.getByRole('heading')).toHaveText('Other title');
  }
}
`;
const HTML = `<h1>Title</h1><div role="dialog" aria-label="New Action Item"><div><input aria-label="Sub-task"><button onclick="document.title='added'">Add</button></div><div><input aria-label="Link"><button disabled>Add</button></div></div><button>New name</button>`;
const FIXTURE = `import { test as base } from '@playwright/test';
import { DemoPage } from '../pages/DemoPage';
import { withActionScreenshots } from '../utils/actionScreenshots';
export const test = base.extend<{ demo: DemoPage }>({
  page: async ({ page }, use) => { await use(withActionScreenshots(page)); },
  demo: async ({ page }, use) => { await use(new DemoPage(page)); },
});
export { expect } from '@playwright/test';
`;
const spec = (body: string) => `import { test, expect } from '../fixtures/test';\nconst HTML = ${JSON.stringify(HTML)};\n${body}`;
const one = (name: string, call = `await demo.${name}();`, html = 'HTML') => `test('${name}', async ({ page, demo }) => { await page.setContent(${html}); ${call} });\n`;

/** kind, text of the line that must be found, text that must be shown to the AI */
const CASES: Record<string, [kind: string, line?: string, shown?: string]> = {
  twoButtons: ['locator', 'HERE-inline', 'async twoButtons('],
  field: ['locator', 'HERE-field', 'async field('],
  constructorField: ['locator', undefined, 'SET-late'],
  chain: ['locator', undefined, 'HERE-chain'],
  helper: ['locator', undefined, 'SHOWN-helper'],
  message: ['locator', 'HERE-message', 'async message('],
  inSpec: ['locator', 'HERE-spec', 'HERE-spec'],
  wrongValue: ['assertion'],
  missingOption: ['data', 'HERE-choose', 'async choose('],
  serverDown: ['app'],
  browserClosed: ['closed'],
  tooSlow: ['slow'],
};

type Reply = (prompt: string) => object;
let reply: Reply = () => ({});
let calls = 0;

async function main() {
  put('playwright.config.ts', `import { defineConfig } from '@playwright/test';\nexport default defineConfig({ testDir: './tests', fullyParallel: true, timeout: 8000, expect: { timeout: 700 }, use: { actionTimeout: 700 }, projects: [{ name: 'chromium', use: { browserName: 'chromium' } }] });\n`);
  put('tsconfig.json', fs.readFileSync(path.join(project, 'tsconfig.json'), 'utf8'));
  put('utils/actionScreenshots.ts', fs.readFileSync(path.join(project, 'utils', 'actionScreenshots.ts'), 'utf8'));
  put('fixtures/test.ts', FIXTURE);
  put('pages/DemoPage.ts', DEMO);
  put('tests/cases.spec.ts', spec(
    ['twoButtons', 'field', 'constructorField', 'chain', 'helper', 'message', 'wrongValue'].map((n) => one(n)).join('') +
      one('inSpec', `\n  await page.getByRole('button', { name: 'Only here' }).click(); // HERE-spec\n`) +
      one('serverDown', 'await demo.field();', `'<p>Failed to load action items: the API is unreachable.</p>'`) +
      `for (const group of ['demo', 'Test Team']) test(group === 'demo' ? 'other data' : 'missingOption', async ({ page, demo }) => { await page.setContent('<select><option>All</option><option>demo</option></select>'); await demo.choose(group); });\n` +
      one('browserClosed', 'await page.close(); await demo.field();') +
      `test('tooSlow', async () => { test.setTimeout(500); await new Promise((r) => setTimeout(r, 3000)); });\n`));
  put('tests/heal.spec.ts', spec(one('twoButtons', `await demo.twoButtons(); await expect(page).toHaveTitle('added');`)));
  fs.symlinkSync(path.join(project, 'node_modules'), path.join(root, 'node_modules'), 'junction');

  const server = http.createServer((q, r) => {
    let body = '';
    q.on('data', (d) => (body += d));
    q.on('end', () => {
      calls++;
      const content = JSON.stringify(reply(JSON.parse(body).messages[1].content));
      r.setHeader('content-type', 'application/json');
      r.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } }));
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  // Only the local stand-in can be reached: address, key and model are all replaced
  Object.assign(process.env, {
    OPENROUTER_BASE_URL: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
    OPENROUTER_API_KEY: 'self-test-key-0000000000000000',
    AGENT_MODEL_CODE: 'self/test',
    AGENT_MAX_CALLS: '50',
    AGENT_MAX_TOKENS: '9000000',
  });

  const { runTests } = await import('./runner');
  const { codeFor, explain, healer } = await import('./healer');

  // Mistakes that really happened in this project: they must be recognised
  if (part === 'rules') {
    const { looseNames, ruleProblems } = await import('../explorer/explorer');
    const { onlySeparatorDiffers } = await import('./runner');
    const loose = (code: string) => ruleProblems('pages/X.ts', code).length;
    check('button name without exact is refused', loose(`this.page.getByRole('button',{name:'Create'})`) === 1);
    check('the same over several lines, and with a variable in the name', looseNames('page.getByRole("link", {\n  name: `Open ${title}`,\n})').length === 1);
    check('exact name, regex name and other roles are fine', loose(`dialog.getByRole('button', { name: 'Create', exact: true }); page.getByRole('button', { exact: true, name: \`Open \${x}\` }); page.getByRole('button', { name: /^Create$/ }); page.getByRole('dialog', { name: 'New Action Item' })`) === 0);

    const said = (expected: string, received: string) => `Error: expect(locator).toContainText(expected) failed\n\nLocator: getByRole('main')\n${expected}\n${received}\nTimeout: 7000ms\n`;
    const page = 'Received string:  "No projectTeam A\u00b75 members\u00b7by Someone"';
    check('only a separator differs (pattern)', onlySeparatorDiffers(said('Expected pattern: /Team A\\s*5 members?/', page)));
    check('only a separator differs (text)', onlySeparatorDiffers(said('Expected substring: "Team A 5 members"', page)));
    check('a wrong value is NOT called a separator', !onlySeparatorDiffers(said('Expected pattern: /Team A\\s*6 members?/', page)) && !onlySeparatorDiffers(said('Expected substring: "Team B 5 members"', page)));
    const failure = { title: 't', specFile: '', specLine: 1, kind: 'assertion', message: said('Expected pattern: /Team A\\s*5 members?/', page) } as unknown as Parameters<typeof explain>[0];
    check('the healer says it is the script', /problem of the script/.test(explain(failure).join(' ')));

    const { checkWorkflow } = await import('../doctor/checks');
    put('.env.example', 'ADMIN_EMAIL=\nTARGET_EMAIL=\n');
    put('test-data/users.ts', `required('ADMIN_EMAIL'); required('TARGET_EMAIL'); process.env.OPTIONAL_SWITCH;`);
    put('.github/workflows/qa.yml', 'run: npm run test:chrome\nenv:\n  ADMIN_EMAIL: x\n');
    const env = checkWorkflow(root).map((i) => i.message).join();
    check('doctor names a key that GitHub does not get', /does not pass TARGET_EMAIL:/.test(env), env);
    server.close();
    return;
  }

  if (part === 'find') {
    const res = runTests(root, ['tests/cases.spec.ts'], 'chromium', 90_000, 3);
    check('tests ran', res.ok && res.failed === Object.keys(CASES).length, `failed=${res.failed} ${res.loadError ?? ''}`);
    for (const [name, [kind, line, shown]] of Object.entries(CASES)) {
      const f = res.failures.find((x) => x.title.endsWith(name));
      if (!f) { check(name, false, 'no failure reported'); continue; }
      check(`${name}: sorted as ${kind}`, f.kind === kind, `got ${f.kind}: ${f.message.slice(0, 200)}`);
      const text = f.frame ? read(f.frame.file).split('\n')[f.frame.line - 1] : '';
      if (line) check(`${name}: exact line`, text.includes(line), `got ${f.frame?.file}:${f.frame?.line} ${text.trim()}`);
      if (shown) check(`${name}: AI sees the code`, !!f.frame && codeFor(root, f.frame.file, [f]).includes(shown), `got ${f.frame?.file}:${f.frame?.line}`);
    }
    const text = res.failures.filter((f) => f.title.endsWith('missingOption')).flatMap(explain).join('\n');
    check('missingOption: says what is missing, what is offered, and that other data passes', /missing: "Test Team"\. Offered instead: All, demo/.test(text) && /other data/.test(text), text);
    server.close();
    return;
  }

  const log = console.log;
  const lines: string[] = [];
  const heal = async (r: Reply) => {
    reply = r;
    calls = 0;
    lines.length = 0;
    put('pages/DemoPage.ts', DEMO);
    console.log = (...a: unknown[]) => void lines.push(a.join(' '));
    try { await healer({ root, apply: true, files: ['tests/heal.spec.ts'] }); } finally { console.log = log; }
    return { calls, said: lines.join('\n'), changed: read('pages/DemoPage.ts') !== DEMO };
  };
  const old = `dialog.getByRole('button', { name: 'Add', exact: true }).click();`;
  const patch = (text: string) => ({ diagnosis: 'demo', patches: [{ file: 'pages/DemoPage.ts', old, new: text }] });
  const good = patch(`dialog.locator('div').filter({ has: this.page.getByRole('textbox', { name: 'Sub-task' }) }).getByRole('button', { name: 'Add', exact: true }).click();`);

  if (part === 'more') {
    const r = await heal((p) => (p.includes('async filler7(') ? good : { diagnosis: 'need more', need: ['DemoPage.filler7'], patches: [] }));
    check('AI asks for more code, gets it, repair is kept', r.changed && r.calls === 2, `calls=${r.calls} ${r.said.slice(-300)}`);
  }

  if (part === 'trick') {
    let r = await heal(() => patch(`dialog.getByRole('button', { name: 'Add', exact: true }).first().click({ force: true });`));
    check('a trick (force) is refused and undone', !r.changed && /hides the failure/.test(r.said), r.said.slice(-300));
    const paid = r.calls;

    r = await heal(() => good);
    check('same failure again: not paid twice', paid > 0 && r.calls === 0 && /NOT ASKED AGAIN/.test(r.said), `calls=${r.calls}`);

  }

  if (part === 'wrong') {
    const r = await heal(() => patch(`dialog.getByRole('button', { name: 'Wrong', exact: true }).click();`));
    check('a wrong repair is undone', !r.changed && /ROLLED BACK/.test(r.said), r.said.slice(-300));
  }

  server.close();
}

async function all() {
  const codes = await Promise.all(PARTS.map((p) => new Promise<number>((done) => {
    const child = spawn(process.execPath, [...process.execArgv, __filename, p], { cwd: project });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => { process.stdout.write(out); done(code ?? 1); });
  })));
  const failed = codes.filter(Boolean).length;
  console.log(failed ? '[selftest] PROBLEM: do not trust the healer, see FAIL above' : '[selftest] the healer works');
  process.exitCode = failed ? 1 : 0;
}

if (!part) void all();
else main()
  .catch((e) => check('self-test finished', false, String(e?.stack ?? e)))
  .finally(() => {
    // The link first: only the link may go, never the real node_modules behind it
    try { fs.unlinkSync(path.join(root, 'node_modules')); } catch { try { fs.rmdirSync(path.join(root, 'node_modules')); } catch { /* not created */ } }
    if (!fs.existsSync(path.join(root, 'node_modules'))) fs.rmSync(root, { recursive: true, force: true });
    process.exitCode = bad ? 1 : 0;
  });
