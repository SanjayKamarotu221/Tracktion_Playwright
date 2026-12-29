// Playwright tests ni JSON reporter tho run chesi failures ni structured ga istundi (FREE, LLM ledu).
import fs from 'fs';
import os from 'os';
import path from 'path';
import { run, SAFE_ARG } from '../core/shell';
import { toRel } from '../core/patch';
import { redact } from '../core/llm';

export type FailureKind = 'app' | 'closed' | 'slow' | 'data' | 'locator' | 'assertion' | 'credentials' | 'other';

export interface Frame { file: string; line: number; col: number }

export interface Failure {
  title: string;
  specFile: string; // tests/... (relative)
  specLine: number; // test() line, re-run ki: file:line
  project: string;
  kind: FailureKind;
  message: string; // ANSI lekunda, trimmed
  locator?: string; // call log nundi failing locator, e.g. getByRole('button', { name: 'Sign In' })
  usage?: Frame; // pages/ line that used the locator
  frame?: Frame; // fix cheyalsina place: pages/ lo first frame, lekapothe spec
  alsoPassed?: string[]; // the same test() for other data (roles, projects) that passed in this run
  trace?: Frame[]; // every pages/ and tests/ line on the way to the failure
  errorContext?: string; // Playwright page snapshot at failure (error-context.md)
}

export interface Skip { title: string; specFile: string; specLine: number; reason: string }

export interface RunResult {
  ok: boolean; // false = tests load avvaledu (config / compile error) leda run timeout
  loadError?: string;
  passed: number;
  failed: number;
  skipped: number;
  flaky: number;
  failures: Failure[];
  skips: Skip[];
}

export function printSkips(res: RunResult) {
  res.skips.forEach((s) => console.log(`   - [skipped] ${s.title}  (${s.specFile}:${s.specLine})\n       reason: ${redact(s.reason)}`));
}

/** The useful lines of a Playwright error: what failed, expected / received, locator. No call log or code frame. */
export function reasonLines(message: string, max = 10): string[] {
  const lines = message.split(/\r?\n/).map((l) => l.trim());
  const out: string[] = [];
  let inLog = false;
  for (const l of lines) {
    if (/^Call log:/i.test(l)) { inLog = true; continue; }
    if (!l) { inLog = false; continue; }
    if (inLog || /^(>\s*)?\d+ \||^\||^at /.test(l) || out.includes(l)) continue;
    out.push(l.slice(0, 300));
  }
  return out.slice(0, max).map(redact);
}

const ANSI = /\u001b\[[0-9;]*m/g;

/** Error texts the application itself shows on the page. */
const APP_DOWN = /API is unreachable|Failed to load (action items|projects|users|groups)/i;

export function classify(message: string, snapshot = ''): FailureKind {
  const kind = classifyMessage(message);
  // The element is missing because the page shows an error instead of its data: not a locator problem
  return kind === 'locator' && APP_DOWN.test(snapshot) ? 'app' : kind;
}

/** A value the test needs is not in the list the page offers: which value, and what is there instead. */
export function missingValue(message: string): { wanted: string; offered: string[] } | undefined {
  if (!/\.toContain(Equal)?\(/.test(message)) return; // .not.toContain prints "Expected value: not"
  const wanted = message.match(/^\s*Expected value:\s*"(.*)"\s*$/m)?.[1];
  const list = message.match(/^\s*Received array:\s*(\[.*\])\s*$/m)?.[1];
  if (wanted === undefined || !list) return;
  const offered = [...list.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  return offered.length ? { wanted, offered } : undefined;
}

/** The expected text is there, only a separator between its parts (middle dot, bullet, bar) was not expected. */
export function onlySeparatorDiffers(message: string): boolean {
  const received = message.match(/^\s*Received(?: string)?:\s*"(.*)"\s*$/m)?.[1];
  if (!received || !/[\u00b7\u2022|]/.test(received)) return false;
  const plain = (s: string) => s.replace(/[\u00b7\u2022|]/g, ' ').replace(/\s+/g, ' ').trim();
  const pattern = message.match(/^\s*Expected pattern:\s*\/(.*)\/([a-z]*)\s*$/m);
  if (pattern) {
    try {
      const re = new RegExp(pattern[1], pattern[2].replace(/[gy]/g, ''));
      return !re.test(received) && re.test(plain(received));
    } catch {
      return false; // cut off in the report: no statement
    }
  }
  const part = message.match(/^\s*Expected substring:\s*"(.*)"\s*$/m)?.[1];
  if (part) return !received.includes(part) && plain(received).includes(plain(part));
  const whole = message.match(/^\s*Expected(?: string)?:\s*"(.*)"\s*$/m)?.[1];
  return !!whole && whole !== received && plain(whole) === plain(received);
}

function classifyMessage(message: string): FailureKind {
  // Browser window closed or crashed (not by a test timeout): nothing in the script to repair
  if (/(page, context or browser|browser|context|page) has been closed|page crashed/i.test(message) && !/Test timeout of/i.test(message)) return 'closed';
  // The application or network failed: no change in the test can fix that
  if (/API is unreachable|Failed to load (action items|projects|users|groups)|net::ERR_|ECONNRE(FUSED|SET)|Login did not complete/i.test(message)) return 'app';
  if (/Login failed for|Missing env variable/i.test(message)) return 'credentials';
  if (missingValue(message)) return 'data';
  // The element was found but its value is different: the call log also says "waiting for locator", that is not a locator problem
  if (/^\s*Received\b[^:\n]*:/m.test(message) && !/strict mode violation|element\(s\) not found/i.test(message)) return 'assertion';
  if (
    /strict mode violation|element\(s\) not found|resolved to 0 elements|waiting for (locator|getBy|get_by|frameLocator|page\.locator)/i.test(message)
  )
    return 'locator';
  if (/Expected|Received/.test(message)) return 'assertion';
  // Only "Test timeout", no step named: the test as a whole is too slow
  if (/Test timeout of/i.test(message) && !/^Error: /m.test(message)) return 'slow';
  return 'other';
}

export function frames(root: string, stack: string): Frame[] {
  const out: Frame[] = [];
  // One frame per line: the folder can contain spaces (C:\Users\First Last\...)
  for (const m of stack.matchAll(/^\s*at (?:.*? \()?((?:[A-Za-z]:)?[\\/].*?\.ts):(\d+):(\d+)\)?\s*$/gm)) {
    const rel = toRel(root, m[1]);
    if (rel && !rel.startsWith('node_modules/')) out.push({ file: rel, line: +m[2], col: +m[3] });
  }
  return out;
}

// Call log lo failing locator: "waiting for getByRole('button', { name: 'Sign In' })" / "strict mode violation: locator('x') resolved..."
export function failingLocator(message: string): string | undefined {
  return (
    message.match(/waiting for ((?:getBy\w+|locator|frameLocator)\(.*)$/m)?.[1] ??
    message.match(/strict mode violation: ((?:getBy\w+|locator)\(.*?\)) resolved/)?.[1]
  )?.trim();
}

// Stack lo pages/ frame lekapothe (proxy / wrapper valla async stack poyindi), locator strings tho declaration vethukuthundi
/** The locator is written in the failing line itself (or its chain), not in a readonly field: that line is the place to fix. */
function inlineAt(root: string, usage: Frame | undefined, locator: string): Frame | undefined {
  const last = [...locator.matchAll(/'((?:[^'\\]|\\.)+)'/g)].pop()?.[1];
  if (!usage || !last || !fs.existsSync(path.join(root, usage.file))) return;
  const near = fs.readFileSync(path.join(root, usage.file), 'utf8').split(/\r?\n/).slice(Math.max(0, usage.line - 5), usage.line + 1).join('\n');
  return near.includes(last) ? usage : undefined;
}

function findDeclaration(root: string, locator: string, specFile: string): Frame | undefined {
  const strings = [...locator.matchAll(/'((?:[^'\\]|\\.)+)'|"((?:[^"\\]|\\.)+)"/g)]
    .map((m) => m[1] ?? m[2])
    .filter((s) => s.length >= 2)
    .sort((a, b) => b.length - a.length);
  if (!strings.length) return;
  const files: string[] = [];
  const pagesDir = path.join(root, 'pages');
  if (fs.existsSync(pagesDir)) fs.readdirSync(pagesDir).filter((f) => f.endsWith('.ts')).forEach((f) => files.push(`pages/${f}`));
  if (specFile) files.push(specFile);
  for (const s of strings) {
    const hits: Frame[] = [];
    for (const rel of files) {
      const abs = path.join(root, rel);
      if (!fs.existsSync(abs)) continue;
      fs.readFileSync(abs, 'utf8').split(/\r?\n/).forEach((l, i) => {
        const col = l.indexOf(s);
        if (col >= 0) hits.push({ file: rel, line: i + 1, col: col + 1 });
      });
    }
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) return hits.find((h) => h.file.startsWith('pages/')) ?? hits[0];
  }
}

// "await expect(this.saveButton)..." in the failing line => where saveButton is declared, in the same class
function declarationOf(root: string, usage: Frame | undefined, locator?: string): Frame | undefined {
  if (!usage || !fs.existsSync(path.join(root, usage.file))) return;
  const lines = fs.readFileSync(path.join(root, usage.file), 'utf8').split(/\r?\n/);
  const found: Frame[] = [];
  for (const m of (lines[usage.line - 1] ?? '').matchAll(/this\.(\w+)/g)) {
    const i = lines.findIndex((l) => new RegExp(`^\\s*(?:public\\s+|private\\s+|protected\\s+)?readonly\\s+${m[1]}\\b`).test(l));
    if (i >= 0) found.push({ file: usage.file, line: i + 1, col: 1 });
  }
  const text = locator?.match(/'([^']{2,})'[^']*$/)?.[1];
  return found.find((f) => text && lines[f.line - 1].includes(text)) ?? found[0];
}

/** The one place in pages/ that has exactly this line of code. */
function lineInPages(root: string, code?: string): Frame | undefined {
  const dir = path.join(root, 'pages');
  if (!code || !fs.existsSync(dir)) return;
  const hits = fs.readdirSync(dir).filter((f) => f.endsWith('.ts')).flatMap((f) =>
    fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).flatMap((l, i) => (l.trim() === code ? [{ file: `pages/${f}`, line: i + 1, col: 1 }] : [])));
  return hits.length === 1 ? hits[0] : undefined;
}

/** Shortens long dropdowns; the page around the problem matters, not 200 option names. */
/** Long text: keep the beginning AND the end. Pop-ups and messages are rendered last, cutting the end hides them. */
export function fitSnapshot(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = Math.floor(max * 0.5);
  return `${text.slice(0, head)}\n... (middle left out) ...\n${text.slice(text.length - (max - head))}`;
}

/** Tables: the first rows show the structure; of the rest only rows with one of the `focus` texts matter. */
function shortenRows(input: string[], focus: string[], keepRows = 4): string[] {
  const out: string[] = [];
  const seen = new Map<number, number>();
  const dropped = new Map<number, number>();
  for (let i = 0; i < input.length; i++) {
    const depth = input[i].search(/\S/);
    const isRow = /^\s*- row\b/.test(input[i]);
    for (const d of [...seen.keys()]) if (depth < d) {
      if (dropped.get(d)) out.push(`${' '.repeat(d)}- text: (${dropped.get(d)} more rows like these)`);
      seen.delete(d);
      dropped.delete(d);
    }
    if (!isRow) { out.push(input[i]); continue; }
    let end = i + 1;
    while (end < input.length && input[end].search(/\S/) > depth) end++;
    const n = (seen.get(depth) ?? 0) + 1;
    seen.set(depth, n);
    const block = input.slice(i, end);
    if (n <= keepRows || focus.some((t) => t && block.some((l) => l.toLowerCase().includes(t.toLowerCase())))) { out.push(input[i]); continue; }
    dropped.set(depth, (dropped.get(depth) ?? 0) + 1);
    i = end - 1;
  }
  for (const [d, n] of dropped) out.push(`${' '.repeat(d)}- text: (${n} more rows like these)`);
  return out;
}

export function compactSnapshot(yaml: string, keep = 6, focus: string[] = []): string {
  const out: string[] = [];
  let run = 0;
  const flush = () => { if (run > keep) out.push(`${out[out.length - 1].match(/^\s*/)![0]}- text: (${run - keep} more options)`); run = 0; };
  for (const l of shortenRows(yaml.split(/\r?\n/), focus)) {
    if (/^\s*- option\b/.test(l)) { if (++run <= keep || /\[selected\]/.test(l)) out.push(l); continue; }
    flush();
    out.push(l.replace(/ \[ref=\w+\]| \[cursor=pointer\]/g, ''));
  }
  flush();
  return out.join('\n');
}

/** Page snapshot out of Playwright's error-context.md, with an open dialog FIRST: it is at the end of the page and used to be cut off. */
export function pageSnapshot(errorContext: string | undefined, max = 9000, focus: string[] = []): string {
  // Playwright does not always write a "Page snapshot" heading; the page is the longest yaml block
  const yaml = [...(errorContext ?? '').matchAll(/```yaml\r?\n([\s\S]*?)\r?\n```/g)].map((m) => m[1]).sort((a, b) => b.length - a.length)[0];
  if (!yaml) return '';
  const lines = compactSnapshot(yaml, 6, focus).split('\n');
  const at = lines.findIndex((l) => /^\s*- (alert)?dialog\b/.test(l));
  if (at < 0) return fitSnapshot(lines.join('\n'), max);
  const depth = lines[at].search(/\S/);
  let end = at + 1;
  while (end < lines.length && lines[end].search(/\S/) > depth) end++;
  return ['OPEN DIALOG:', ...lines.slice(at, end), 'REST OF THE PAGE:', ...lines.slice(0, at), ...lines.slice(end)].join('\n').slice(0, max);
}

function pickFrame(all: Frame[], declared?: Frame, fallback?: Frame): Frame | undefined {
  return declared ?? all.find((f) => f.file.startsWith('pages/')) ?? all.find((f) => f.file.startsWith('tests/')) ?? fallback;
}

/** targets: spec files or "file:line"; empty = all tests. */
export function runTests(root: string, targets: string[], project = 'chromium', timeoutMs = 30 * 60_000, workers?: number, repeat?: number): RunResult {
  const bad = [...targets, project].find((a) => !SAFE_ARG.test(a));
  if (bad) throw new Error(`Unsafe test target / project name: ${bad}`);

  const outFile = path.join(os.tmpdir(), `pw-agent-${process.pid}-${Date.now()}.json`);
  const cmd = ['npx', 'playwright', 'test', ...targets, `--project=${project}`, '--reporter=json', ...(workers ? [`--workers=${workers}`] : []), ...(repeat ? [`--repeat-each=${repeat}`] : [])].join(' ');
  const r = run(cmd, root, {
    timeoutMs,
    env: { PLAYWRIGHT_JSON_OUTPUT_FILE: outFile, PLAYWRIGHT_JSON_OUTPUT_NAME: outFile },
  });

  let report: any = null;
  try {
    const raw = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : r.out.slice(r.out.indexOf('{'));
    report = JSON.parse(raw);
  } catch {
    report = null;
  } finally {
    fs.rmSync(outFile, { force: true });
  }

  const empty = { passed: 0, failed: 0, skipped: 0, flaky: 0, failures: [] as Failure[], skips: [] as Skip[] };
  if (r.timedOut) return { ok: false, loadError: `Test run timed out after ${Math.round(timeoutMs / 60000)} min`, ...empty };
  if (!report) {
    const msg = r.out.replace(ANSI, '').split(/\r?\n/).filter((l) => l.trim()).slice(0, 15).join('\n');
    return { ok: false, loadError: msg || `playwright exited with code ${r.code}`, ...empty };
  }
  const topErrors: any[] = report.errors ?? [];
  if (topErrors.length && !(report.suites ?? []).length) {
    return { ok: false, loadError: topErrors.map((e) => (e.message ?? '').replace(ANSI, '')).join('\n').slice(0, 2000), ...empty };
  }

  const res: RunResult = { ok: true, ...empty, failures: [], skips: [] };
  const passedAt = new Map<string, string[]>();
  const walk = (suite: any) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        if (t.status === 'skipped') {
          res.skipped++;
          const notes: any[] = [...(t.annotations ?? []), ...(t.results ?? []).flatMap((x: any) => x.annotations ?? [])];
          const reasons = notes.filter((a) => /^(skip|fixme)$/.test(a.type) && a.description).map((a) => String(a.description));
          res.skips.push({
            title: [...(suite.__titles ?? []), spec.title].filter(Boolean).join(' > '),
            specFile: toRel(root, path.resolve(root, report.config?.rootDir ?? 'tests', spec.file)) ?? spec.file,
            specLine: spec.line,
            reason: [...new Set(reasons)].join('; ') || 'no reason given in the spec (look for test.skip / test.fixme)',
          });
          continue;
        }
        if (t.status === 'expected') {
          res.passed++;
          const at = `${toRel(root, path.resolve(root, report.config?.rootDir ?? 'tests', spec.file)) ?? spec.file}:${spec.line}`;
          passedAt.set(at, [...(passedAt.get(at) ?? []), [...(suite.__titles ?? []), spec.title].filter(Boolean).join(' > ')]);
          continue;
        }
        if (t.status === 'flaky') { res.flaky++; continue; }
        res.failed++;
        const last = (t.results ?? [])[t.results.length - 1] ?? {};
        // Timeout aithe errors[0] = "Test timeout exceeded", asalu locator detail ("waiting for getByRole...")
        // tarvatha error lo untundi => anni errors kalipi chudali
        const errs: any[] = (last.errors ?? []).length ? last.errors : last.error ? [last.error] : [{}];
        const err = errs.find((e) => e.location) ?? errs[0];
        const message = errs.map((e) => String(e.message ?? '').replace(ANSI, '').trim()).filter(Boolean).join('\n\n') || 'unknown error';
        // The JSON report has no separate stack: it is at the end of the message
        const stack = errs.map((e) => `${e.stack ?? ''}\n${e.message ?? ''}`).join('\n').replace(ANSI, '');
        const loc = err.location ? { file: toRel(root, err.location.file) ?? '', line: err.location.line, col: err.location.column } : undefined;
        const ctxAtt = (last.attachments ?? []).find((a: any) => a.name === 'error-context' && a.path);
        let errorContext: string | undefined;
        if (ctxAtt && fs.existsSync(ctxAtt.path)) errorContext = fs.readFileSync(ctxAtt.path, 'utf8');
        const specFile = toRel(root, path.resolve(root, report.config?.rootDir ?? 'tests', spec.file)) ?? spec.file;
        const kind = classify(message, pageSnapshot(errorContext, 200_000));
        const locator = kind === 'locator' ? failingLocator(message) : undefined;
        const stackFrames = frames(root, stack);
        // The stack can be missing (custom expect message, screenshot wrapper): use the reported location, then the code frame in the message
        const shown = String(errs.map((e) => e.snippet ?? '').join('\n') + '\n' + message).replace(ANSI, '').match(/^\s*>\s*\d+\s*\|\s*(.+)$/m)?.[1]?.trim();
        const usage = stackFrames.find((f) => f.file.startsWith('pages/')) ?? (loc?.file.startsWith('pages/') ? loc : undefined) ?? lineInPages(root, shown);
        const declared = locator ? declarationOf(root, usage, locator) ?? inlineAt(root, usage, locator) ?? findDeclaration(root, locator, specFile) : undefined;
        res.failures.push({
          title: [...(suite.__titles ?? []), spec.title].filter(Boolean).join(' > '),
          specFile,
          specLine: spec.line,
          project: t.projectName ?? project,
          kind,
          locator,
          message: message.slice(0, 3000),
          usage,
          trace: stackFrames.filter((f) => /^(pages|tests)\//.test(f.file)),
          frame: pickFrame(stackFrames, declared, loc && loc.file ? loc : undefined),
          errorContext,
        });
      }
    }
    for (const child of suite.suites ?? []) {
      child.__titles = [...(suite.__titles ?? []), child.title]; // describe() names
      walk(child);
    }
  };
  for (const s of report.suites ?? []) { s.__titles = []; walk(s); }
  for (const f of res.failures) f.alsoPassed = [...new Set(passedAt.get(`${f.specFile}:${f.specLine}`) ?? [])].filter((t) => t !== f.title);
  return res;
}

export const PROOF_RUNS = 3;
/** One pass can be luck. A new or changed script must pass several times; no second chances here. */
export function proveStable(root: string, specs: string[], project = 'chromium'): RunResult {
  // Copies of a test that changes the TARGET account would disturb each other
  const alone = specs.some((s) => /\btargetUser\b|['"]TARGET['"]/.test(fs.readFileSync(path.join(root, s.replace(/:\d+$/, '')), 'utf8')));
  console.log(`[runner] proof: running it ${PROOF_RUNS} times${alone ? ', one after the other (it changes the TARGET account)' : ''} ...`);
  return runTests(root, specs, project, undefined, alone ? 1 : 2, PROOF_RUNS);
}

/**
 * Runs the failed tests once more, one at a time. What passes now was a timing / overloaded-app problem and must not
 * be "healed"; what fails twice is real. Unstable tests stay visible in `unstable`.
 */
export function confirmFailures(root: string, res: RunResult, project = 'chromium'): RunResult & { unstable: Failure[] } {
  if (!res.ok || !res.failures.length) return { ...res, unstable: [] };
  const targets = [...new Set(res.failures.map((f) => `${f.specFile}:${f.specLine}`))];
  console.log(`[runner] ${res.failures.length} failure(s): running them again one by one to see which are real ...`);
  const again = runTests(root, targets, project, undefined, 1);
  if (!again.ok) return { ...res, unstable: [] };
  // file:line can match several tests of a loop, so compare by title
  const still = new Set(again.failures.map((f) => `${f.specFile}|${f.title}`));
  const unstable = res.failures.filter((f) => !still.has(`${f.specFile}|${f.title}`));
  unstable.forEach((f) => console.log(`   - [unstable] ${f.title}: passed on the second run. First run: ${redact(f.message.split('\n')[0].slice(0, 160))}`));
  // The second run may contain only the failed ones: keep what the first run knew
  for (const f of again.failures) {
    const first = res.failures.find((x) => x.specFile === f.specFile && x.title === f.title);
    f.alsoPassed = [...new Set([...(first?.alsoPassed ?? []), ...(f.alsoPassed ?? [])])];
  }
  return { ...res, failures: again.failures, failed: again.failures.length, flaky: res.flaky + unstable.length, unstable };
}
