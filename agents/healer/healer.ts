
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { ask, assertLlmConfig, parseJson, redact } from '../core/llm';
import { Allow, numberedExcerpt, Patch, Transaction } from '../core/patch';
import { checkTs } from '../doctor/checks';
import { frameworkDigest, LATE_RECORDS } from '../core/context';
import { rolesText } from '../core/roles';
import { relevantPages, ruleProblems } from '../explorer/explorer';
import { confirmFailures, Failure, fitSnapshot, missingValue, onlySeparatorDiffers, pageSnapshot, printSkips, runTests, RunResult } from './runner';

export interface HealerOptions {
  root?: string;
  apply?: boolean;
  file?: string; 
  files?: string[]; // several specs (test case IDs from Excel)
  project?: string;
  first?: RunResult; // already run and confirmed by the caller
  /** The script was written a minute ago and never passed: its own guesses (steps, wording) may be corrected too. */
  fresh?: { about: string; seen: string };
  maxRounds?: number;
  /** Ask the AI even if it could not repair exactly this failure before. */
  again?: boolean;
}

export const ADVICE: Record<string, string> = {
  app: 'the application or network failed (API error, or too slow). The test is not the problem: check the QA environment and run again.',
  assertion: 'value/behaviour changed (app bug or expected change). Not auto-healed: assertions are never changed by the healer.',
  closed: 'the browser window was closed or crashed during the test. Run it again, and do not close the window in --headed mode.',
  slow: 'the test ran out of time without one failing step: it does too much, or the application is slow. Run it alone; if it still happens, raise its timeout or split it.',
  data: 'a value the test needs is not offered to this account. Not auto-healed: choosing another value could hide a real bug.',
  credentials: 'login / .env problem. Check the account keys in .env (doctor shows missing keys).',
  other: 'not a locator problem. Needs manual investigation (see the error above).',
};

/** What a person needs to know and decide, in plain words. */
export function explain(f: Failure): string[] {
  const out = [ADVICE[f.kind] ?? 'the page has no single element matching this locator: it changed, did not load, or the locator is wrong.'];
  const missing = f.kind === 'data' ? missingValue(f.message) : undefined;
  const others = f.alsoPassed ?? [];
  const names = others.slice(0, 6).map((t) => t.split(' > ').pop()).join('; ');
  if (f.kind === 'assertion' && onlySeparatorDiffers(f.message))
    out.push('all expected values ARE on the page, only a separator between them (a dot or bar) differs. That is a problem of the script, not of the application: let the check allow the separator, and keep every value in it.');
  if (/strict mode violation/i.test(f.message))
    out.push('several elements match: the locator is too loose. Often a record left by another test has the same word in its title. Use exact: true or look inside the dialog, never .first().');
  if (missing) {
    out.push(`missing: "${missing.wanted}". Offered instead: ${missing.offered.slice(0, 15).join(', ')}${missing.offered.length > 15 ? ', ...' : ''}`);
    if (others.length) out.push(`the same test passes with other data (${names}), so the script itself works. Look at this account and its data.`);
    out.push(`you decide: 1) this account should have "${missing.wanted}": add it in the application, no code change. 2) it should not: tell the manager which value to use for this account. 3) it has it already, but the page does not show it: that is an app bug.`);
  } else if (others.length) out.push(`the same test passes with other data (${names}), so look first at what is different for this one.`);
  return out;
}

function resolveSpec(root: string, file: string): string {
  const [name, line] = file.split(/:(?=\d+$)/);
  const withLine = (p: string) => (line ? `${p}:${line}` : p);
  if (fs.existsSync(path.join(root, name))) return withLine(name.replace(/\\/g, '/'));
  
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.toLowerCase() === path.basename(name).toLowerCase()) found.push(path.relative(root, p).replace(/\\/g, '/'));
    }
  };
  walk(path.join(root, 'tests'));
  if (found.length === 1) return withLine(found[0]);
  throw new Error(found.length ? `"${file}" matches several specs: ${found.join(', ')}` : `Spec not found: ${file}`);
}

function report(res: RunResult, root = process.cwd()) {
  console.log(`[healer] passed=${res.passed} failed=${res.failed} flaky=${res.flaky} skipped=${res.skipped}`);
  printSkips(res);
  const outDir = path.join(root, 'agents', 'output', 'healer');
  res.failures.forEach((f, i) => {
    const where = f.frame ? `${f.frame.file}:${f.frame.line}` : f.specFile;
    console.log(`   - [${f.kind}] ${f.title}  (${f.specFile}:${f.specLine})\n       at ${where}: ${f.message.split('\n')[0].slice(0, 140)}`);
    if (f.locator) console.log(`       failing locator: ${f.locator}`);
    // Page snapshot ni save chesthundi: Copilot / nuvvu LLM lekunda kuda fix cheyochu
    if (f.errorContext) {
      fs.mkdirSync(outDir, { recursive: true });
      const file = path.join(outDir, `failure-${i + 1}.md`);
      fs.writeFileSync(file, redact(`# ${f.title}\n\nError:\n\`\`\`\n${f.message}\n\`\`\`\n\n${f.errorContext}`));
      console.log(`       page snapshot: ${path.relative(root, file).replace(/\\/g, '/')}`);
    }
  });
}


/** First and last line of the class member (method or field) around a line. */
export function memberAt(lines: string[], line: number): [number, number] {
  const depth = (l: string) => (l.trim() && !/^\s*\*/.test(l) ? l.search(/\S/) : Infinity);
  const unit = Math.min(...lines.map(depth).filter((d) => d > 0));
  const opens = (l: string) => depth(l) === unit && !/^\s*([)}\]*]|\/[/*])/.test(l);
  let a = line - 1;
  while (a > 0 && !opens(lines[a])) a--;
  let b = Math.max(a, line - 1);
  while (b < lines.length - 1 && !(depth(lines[b]) === unit && /([;}])\s*$/.test(lines[b]))) b++;
  return [a + 1, b + 1];
}

/** Code the AI asked for: "methodName", "ClassName.methodName" or "pages/X.ts:120". */
export function codeByName(root: string, wanted: string[]): string {
  const out: string[] = [];
  const files = fs.readdirSync(path.join(root, 'pages')).filter((f) => f.endsWith('.ts')).map((f) => `pages/${f}`);
  for (const w of wanted.slice(0, 5)) {
    const at = w.match(/([\w.-]+\.ts):(\d+)/);
    const name = w.replace(/\(.*$/, '').split('.').pop()!.trim();
    for (const f of files) {
      const text = fs.readFileSync(path.join(root, f), 'utf8');
      const lines = text.split(/\r?\n/);
      const hit = at ? (f.endsWith(`/${at[1]}`) ? +at[2] : 0) : /^\w{3,}$/.test(name) ? lines.findIndex((l) => new RegExp(`^\\s*(?:(?:public|private|protected|readonly|static|async)\\s+)*${name}\\s*[(<=:]`).test(l)) + 1 : 0;
      if (hit > 0 && hit <= lines.length) out.push(numberedExcerpt(text, [memberAt(lines, hit)], f));
    }
  }
  return out.join('\n');
}

export function codeFor(root: string, file: string, fails: Failure[]): string {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  const lines = text.split(/\r?\n/);
  if (lines.length <= 220) return numberedExcerpt(text, [[1, lines.length]], file);
  const ranges: [number, number][] = [];
  const spots = fails.flatMap((f) => [f.frame, f.usage, ...(f.trace ?? [])]).filter((x) => x?.file === file);
  for (const ln of new Set(spots.map((x) => x!.line))) {
    // The whole method, so nothing has to be guessed; of a very long one the part around the line
    const [a, b] = memberAt(lines, ln);
    const [from, to] = [Math.max(a, ln - 60), Math.min(b, ln + 40)];
    ranges.push([from, to]);
    for (const m of lines.slice(from - 1, to).join('\n').matchAll(/this\.(\w+)/g)) {
      const decl = lines.findIndex((l) => new RegExp(`^\\s*(?:(?:public|private|protected|readonly|static|async)\\s+)*${m[1]}\\s*[(<=:]`).test(l));
      if (decl >= 0) { const [x, y] = memberAt(lines, decl + 1); ranges.push([x, Math.min(y, x + 30)]); }
      // Declared as "x: Locator;" and filled in the constructor
      const set = lines.findIndex((l) => new RegExp(`^\\s*this\\.${m[1]}\\s*=`).test(l));
      if (set >= 0) ranges.push([set + 1, set + 4]);
    }
  }
  if (!ranges.length) ranges.push([1, 80]);
  return numberedExcerpt(text, ranges, file);
}

/** 'locator': only the definition. 'steps': the page works differently now, so steps in the page methods / spec may change too. */
type Mode = 'locator' | 'steps';

// Ways to make a test green without testing anything. Counted before and after, so existing code is not blamed.
const CHEATS = /test\.(skip|fixme|fail|only)\b|\bforce:\s*true|\bcatch\s*[({]|\.catch\(|expect\.soft|waitForTimeout|page\.route\(/g;
export function cheats(p: Patch): string[] {
  const count = (s: string): string[] => s.match(CHEATS) ?? [];
  const before = count(p.old ?? '');
  return count(p.new ?? '').filter((c) => { const i = before.indexOf(c); if (i < 0) return true; before.splice(i, 1); return false; });
}

const healableBy = (fresh: boolean) => (f: Failure) => (f.kind === 'locator' || f.kind === 'other' || (fresh && (f.kind === 'assertion' || f.kind === 'data'))) && !!f.frame;

async function llmHeal(root: string, file: string, fails: Failure[], mode: Mode = 'locator', feedback = '', fresh?: HealerOptions['fresh'], wanted = ''): Promise<{ diagnosis: string; patches: Patch[] }> {
  const rules = fs.existsSync(path.join(root, 'agents', 'framework-rules.md'))
    ? fs.readFileSync(path.join(root, 'agents', 'framework-rules.md'), 'utf8').trim()
    : '';
  const system =
    'You repair broken Playwright LOCATORS in a Page-Object-Model framework. The application UI changed and a locator ' +
    'no longer matches. Using the PAGE SNAPSHOT captured at the moment of failure, update the locator so it matches the CURRENT page.\n' +
    (mode === 'steps'
      ? 'Changing the locator alone was not enough: the page needs other STEPS (e.g. a field must be filled before another becomes available, a dialog must be opened, data must be loaded first, one role sees a different form).\n' +
        'Rules:\n- You may change locators AND add or reorder steps in page-object methods and in the failing spec. New locators/methods go in pages/, the spec only calls page-object methods.\n' +
        '- Never use test.skip/fixme/only, force: true, try/catch, expect.soft or an "if visible" around a check: that hides the problem.\n' +
        '- If the application itself looks wrong, return no patches and say so.\n'
      : 'Rules:\n- Change ONLY locator definitions (getByRole/getByLabel/getByText/getByTestId/locator/xpath arguments, accessible names, exact:true, .first()/.nth() only if the snapshot proves duplicates).\n') +
    (mode === 'steps' ? `- ${LATE_RECORDS} Use it when a record is missing after create / save, before you call it a bug of the application. Existing assertions stay, after this block.\n` : '') +
    '- Prefer getByRole/getByLabel/getByTestId over XPath/CSS when rewriting.\n' +
    '- "strict mode violation" = the locator is too loose: add exact: true or look inside the dialog / row it belongs to. Do not use .first()/.nth() when that is enough.\n' +
    (fresh
      ? '- This script is NEW and never passed. An assertion the writer only guessed (wording of a message, a pop-up that closes by itself) may be corrected to what the page really shows. An assertion that checks an EXPECTED RESULT of the test case must stay as strict as it is.\n' +
        '- If the application contradicts an EXPECTED RESULT, return no patches and start the diagnosis with "APP BUG:". NEVER add waitForTimeout.\n'
      : '- NEVER change assertions, expected values, test data, timeouts or business logic. NEVER add waitForTimeout.\n') +
    (fresh
      ? '- A record that "disappears" after a change is usually not a bug: another view (e.g. one for the whole organisation), a filter, or the rights of the account decide what is listed. Compare ACCOUNT ROLES and the walkthrough before you say APP BUG.\n' +
        '- A test that edits a record must create its own first (unique name with Date.now(), existing page methods). If the script takes an existing record from a list, correct that too.\n'
      : '') +
    '- Minimal edit. "old" must be copied exactly from CODE WITHOUT the "N| " line-number prefix and must be unique in the file.\n' +
    '- The same locator is shared by all roles/tests: the new one must also work for tests that pass today. If the page is genuinely different for one role (other steps needed), return no patches and say so.\n' +
    '- If the snapshot does not clearly show the replacement element, return no patches and explain in diagnosis.\n' +
    `${rules ? `Framework rules:\n${rules}\n` : ''}` +
    (wanted ? '' : '- If CODE does not contain the text you must change, return no patches and list the missing methods or "pages/File.ts:LINE" in "need": you get them once.\n') +
    'Reply ONLY JSON: {"diagnosis":"<one or two sentences>","need":[],"patches":[{"file":"<path>","old":"<exact text>","new":"<replacement>"}]}';
  const failText = fails
    .map((f, i) => {
      const snap = pageSnapshot(f.errorContext);
      return (
        `#${i + 1} TEST: ${f.title} (${f.specFile}:${f.specLine})\nFAILED AT: ${f.frame ? `${f.frame.file}:${f.frame.line}` : '?'}\n` +
        (f.locator ? `FAILING LOCATOR: ${f.locator}\n` : '') +
        `ERROR:\n${f.message.slice(0, 1500)}\n` +
        (f.alsoPassed?.length ? `THE SAME TEST PASSES FOR: ${f.alsoPassed.slice(0, 6).join('; ')}. Your change must keep these passing.\n` : '') +
        (snap ? `PAGE SNAPSHOT AT FAILURE:\n${snap}\n` : 'PAGE SNAPSHOT: not available\n')
      );
    })
    .join('\n');
  // For steps the AI also needs the spec and the page method that was running
  const more = mode === 'steps' ? [...new Set(fails.flatMap((f) => [f.usage?.file, f.specFile]))].filter((x): x is string => !!x && x !== file) : [];
  // Other page classes on the way to the failure
  const onTheWay = [...new Set(fails.flatMap((f) => (f.trace ?? []).map((x) => x.file)))].filter((x) => x.startsWith('pages/') && x !== file && !more.includes(x));
  // A new script may need methods that exist elsewhere, and the end of the class to add its own
  const helpers = fresh ? relevantPages(root, `${fresh.about} ${fresh.seen}`, '').filter((x) => x !== file && !more.includes(x)) : [];
  const tail = (x: string) => { const t = fs.readFileSync(path.join(root, x), 'utf8'); const n = t.trimEnd().split(/\r?\n/).length; return numberedExcerpt(t, n <= 220 ? [[1, n]] : [[n - 14, n]], x); };
  const code = [codeFor(root, file, fails), ...onTheWay.map((x) => codeFor(root, x, fails)), ...(wanted ? [wanted] : []), ...(fresh && file.startsWith('pages/') ? [tail(file)] : []), ...helpers.map(tail), ...more.map((x) => numberedExcerpt(fs.readFileSync(path.join(root, x), 'utf8'), [[1, 220]], x))].join('\n');
  const known = fresh ? `FRAMEWORK:\n${frameworkDigest(root)}\nACCOUNT ROLES: ${rolesText()}\n\nTEST CASE:\n${fresh.about}\n\n${fresh.seen ? `OBSERVED WALKTHROUGH (what really happens in the application):\n${fitSnapshot(fresh.seen, 8000)}\n\n` : ''}` : '';
  const user = `${known}${failText}\nCODE:\n${code}${feedback ? `\n\nTRIED BEFORE, DID NOT WORK:\n${feedback}` : ''}`;
  const reply = await ask({ model: process.env.AGENT_MODEL_CODE ?? '', system, user, maxTokens: fresh ? 10_000 : 6000 });
  const parsed = parseJson<{ diagnosis?: string; need?: unknown; patches?: Patch[] }>(reply);
  const need = Array.isArray(parsed.need) ? parsed.need.filter((x): x is string => typeof x === 'string') : [];
  if (!wanted && need.length && !parsed.patches?.length) {
    const found = codeByName(root, need);
    if (found) {
      console.log(`[healer] the AI needs more code: ${need.slice(0, 5).join(', ')}`);
      return llmHeal(root, file, fails, mode, feedback, fresh, found);
    }
  }
  return { diagnosis: parsed.diagnosis ?? '', patches: Array.isArray(parsed.patches) ? parsed.patches : [] };
}

// Failures the AI could not repair. Same error and same code = same answer, so it is not paid for twice.
const triedFile = (root: string) => path.join(root, 'agents', 'output', 'healer-tried.json');
type Tried = Record<string, { at: number; why: string }>;
function readTried(root: string): Tried {
  try { return JSON.parse(fs.readFileSync(triedFile(root), 'utf8')); } catch { return {}; }
}
function saveTried(root: string, key: string, why?: string) {
  const all = readTried(root);
  delete all[key];
  if (why) all[key] = { at: Date.now(), why };
  fs.mkdirSync(path.dirname(triedFile(root)), { recursive: true });
  fs.writeFileSync(triedFile(root), JSON.stringify(all, null, 2));
}
function failureKey(root: string, fails: Failure[], fresh: boolean): string {
  const read = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
  const files = [...new Set(fails.flatMap((f) => [f.specFile, ...[f.frame, f.usage, ...(f.trace ?? [])].map((x) => x?.file ?? '')]))].filter(Boolean).sort();
  const errors = fails.map((f) => `${f.title}|${f.locator ?? ''}|${f.message.split('\n')[0]}`.replace(/\d+/g, '#')).sort();
  // A changed healer may do better: its own code is part of the key
  const own = ['healer.ts', 'runner.ts'].map((f) => read(path.join(__dirname, f)));
  return createHash('sha1').update(JSON.stringify([fresh, errors, files.map((f) => read(path.join(root, f))), own])).digest('hex');
}

const tsErrors = (root: string) => checkTs(root).length;

export async function healer(opts: HealerOptions = {}): Promise<void> {
  const root = opts.root ?? process.cwd();
  if (opts.apply) assertLlmConfig('code'); // fail fast, before a long test run
  const project = opts.project ?? 'chromium';
  const targets = (opts.files ?? (opts.file ? [opts.file] : [])).map((f) => resolveSpec(root, f));

  if (!opts.first) console.log(`[healer] running ${targets.join(' ') || 'ALL tests'} on ${project} ...`);
  let res = opts.first ?? confirmFailures(root, runTests(root, targets, project), project);
  if (!res.ok) {
    console.log(`[healer] Tests could not run/load:\n${res.loadError}\n[healer] This is a framework problem: try  npx tsx agents/manager.ts "check framework" (doctor).`);
    return;
  }
  fs.rmSync(path.join(root, 'agents', 'output', 'healer'), { recursive: true, force: true });
  report(res, root);
  if (!res.failed) {
    console.log('[healer] No failing tests. Nothing to heal.');
    return;
  }

  const canHeal = healableBy(!!opts.fresh);
  const notHealable = res.failures.filter((f) => !canHeal(f));
  for (const f of notHealable) explain(f).forEach((l, i) => console.log(i ? `         ${redact(l)}` : `[healer] ${f.title.split(' > ').pop()}: ${redact(l)}`));

  let healable = res.failures.filter(canHeal);
  if (!healable.length) {
    console.log('[healer] Nothing the healer may change.');
    return;
  }
  console.log(`[healer] ${healable.length} failure(s) can be healed.`);
  if (!opts.apply) {
    console.log('[healer] DRY RUN: nothing was changed. Add --apply to heal (uses the LLM, then re-runs the tests to verify).');
    return;
  }

  const key = failureKey(root, healable, !!opts.fresh);
  const before = readTried(root)[key];
  if (before && !(opts.again ?? process.argv.includes('--again')) && Date.now() - before.at < 24 * 3600_000) {
    console.log(`[healer] NOT ASKED AGAIN, nothing was spent: the AI already failed on this error and the code has not changed since.\n         Last answer: ${redact(before.why)}\n         Correct it by hand with the page snapshot above, or add --again to ask once more.`);
    return;
  }

  const specFiles = new Set(healable.map((f) => f.specFile));
  const allow: Allow = (rel) => rel.endsWith('.ts') && (rel.startsWith('pages/') || specFiles.has(rel));
  const baselineTs = tsErrors(root);
  let mode: Mode = !opts.fresh && healable.some((f) => f.kind === 'locator') ? 'locator' : 'steps';
  let failedBefore = res.failures.filter((f) => specFiles.has(f.specFile)).length;
  let feedback = '';
  let secondTry = false;

  for (let round = 1; round <= (opts.maxRounds ?? (opts.fresh ? 4 : 3)); round++) {
    // Cheapest repair first. When it does not work, one try with changed steps; when that fails too, a person must look.
    const escalate = (why: string): boolean => {
      console.log(`[healer] ${why}`);
      saveTried(root, key, why.slice(0, 600));
      if (/APP BUG:/.test(why)) return false; // the test found something: that is a result, not a repair job
      if (mode === 'steps' && opts.fresh && !secondTry) {
        secondTry = true;
        feedback = why;
        console.log('[healer] one more try, with the reason');
        return true;
      }
      if (mode === 'steps') return false;
      mode = 'steps';
      feedback = why;
      console.log('[healer] a new locator is not enough: trying to correct the steps');
      return true;
    };
    const byFile = new Map<string, Failure[]>();
    for (const f of healable) byFile.set(f.frame!.file, [...(byFile.get(f.frame!.file) ?? []), f]);

    const tx = new Transaction(root);
    const said: string[] = [];
    let applied = 0;
    try {
      for (const [file, fails] of [...byFile].slice(0, 3)) {
        if (!allow(file)) {
          console.log(`[healer] ${file}: outside pages/ and failing specs, skipped`);
          continue;
        }
        // The same broken locator in five tests is one problem: two examples are enough and cost less
        const { diagnosis, patches } = await llmHeal(root, file, fails.slice(0, 2), mode, feedback, opts.fresh);
        if (diagnosis) said.push(`${file}: ${diagnosis}`);
        for (const p of patches) {
          const bad = cheats(p);
          const rel = p.file.replace(/\\/g, '/');
          const text = () => (fs.existsSync(path.join(root, rel)) ? fs.readFileSync(path.join(root, rel), 'utf8') : '');
          const rulesBefore = ruleProblems(rel, text()).length;
          const r = bad.length ? { ok: false, why: `it hides the failure (${bad.join(', ')})` } : tx.patch(p, allow, { protectAssertions: !opts.fresh });
          if (r.ok && ruleProblems(rel, text()).length > rulesBefore) {
            said.push('the patch broke a framework rule');
            applied = -1;
            break;
          }
          console.log(r.ok ? `[healer] PATCHED: ${p.file}` : `[healer] patch rejected: ${r.why}`);
          if (r.ok) applied++;
          else said.push(`patch rejected: ${r.why}`);
        }
        if (applied < 0) break;
      }
    } catch (e) {
      tx.rollback();
      saveTried(root, key); // budget or network: not an answer
      throw e;
    }
    if (applied <= 0) {
      tx.rollback();
      if (escalate(`No safe change found. ${said.join(' ')}`)) continue;
      return;
    }
    said.forEach((s) => console.log(`[healer] ${s}`));

    if (tsErrors(root) > baselineTs) {
      tx.rollback();
      if (escalate('The change had TypeScript errors. ROLLED BACK.')) continue;
      return;
    }

    // The whole spec, not only the failed test: a fix for one role must not break the others
    const specs = [...specFiles];
    console.log(`[healer] round ${round} (${mode}): re-running ${specs.join(' ')} ...`);
    const after = confirmFailures(root, runTests(root, specs, project), project);
    const left = after.failures.filter(canHeal);
    if (after.failures.some((f) => f.kind === 'app')) {
      tx.rollback();
      saveTried(root, key);
      console.log(`[healer] The application failed during the check, so the change cannot be proven. ROLLED BACK. ${ADVICE.app}`);
      return;
    }
    // A long new script fails at one place after the other: getting further is progress, keep it and go on from there
    const where = (list: Failure[]) => list.map((f) => `${f.title}|${f.locator ?? ''}|${f.message.split('\n').slice(0, 6).join(' ')}`).sort().join('\n');
    if (opts.fresh && after.ok && left.length && left.length === healable.length && after.failures.length <= failedBefore && where(left) !== where(healable)) {
      console.log(`[healer] the script gets further now, next problem: ${left[0].message.split('\n')[0].slice(0, 160)}`);
      feedback = `Already corrected: ${said.join(' ')}`;
      healable = left;
      failedBefore = after.failures.length;
      continue;
    }
    if (!after.ok || left.length >= healable.length || after.failures.length > failedBefore) {
      tx.rollback();
      if (after.ok) report(after);
      const now = after.failures[0]?.message.split('\n')[0].slice(0, 200) ?? '';
      if (escalate(`No improvement (${healable.length} -> ${after.ok ? left.length : '?'} to heal). ROLLED BACK. ${said.join(' ')} Error after the change: ${now}`)) continue;
      return;
    }
    report(after);
    saveTried(root, key);
    console.log(`[healer] Kept changes in: ${tx.files.join(', ')}`);

    after.failures.filter((f) => !canHeal(f)).forEach((f) => console.log(`[healer] still failing (${f.kind}): ${f.title} - ${ADVICE[f.kind]}`));
    healable = left;
    failedBefore = after.failures.length;
    feedback = '';
    if (!healable.length) {
      console.log('[healer] Done. Review the changes with: git diff pages tests');
      return;
    }
  }
  console.log('[healer] Max rounds reached. Remaining failures need your attention.');
}

/** Skipped although the account exists: a part of the test case that was never automated. */
export const unfinished = (res: RunResult) => res.skips.filter((s) => !/credential|not configured|not set|missing in \.env/i.test(s.reason));

/**
 * Automates the skipped part of a script, from what the walkthrough saw. The tests that pass today are safe: if the
 * result is not better, every file is put back.
 */
export async function completeSkipped(o: { root?: string; specs: string[]; before: RunResult; about: string; seen: string; project?: string }): Promise<RunResult> {
  const root = o.root ?? process.cwd();
  const project = o.project ?? 'chromium';
  const files = [...o.specs, ...fs.readdirSync(path.join(root, 'pages')).filter((f) => f.endsWith('.ts')).map((f) => `pages/${f}`)];
  const saved = files.map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')] as const);
  const restore = (why: string) => {
    for (const [f, text] of saved) if (fs.readFileSync(path.join(root, f), 'utf8') !== text) fs.writeFileSync(path.join(root, f), text);
    console.log(`[healer] skipped part NOT completed: ${why} Everything was put back.`);
    return o.before;
  };
  const used = [...new Set([...relevantPages(root, `${o.about} ${o.seen}`, '')])];
  const show = (f: string) => { const t = fs.readFileSync(path.join(root, f), 'utf8'); return numberedExcerpt(t, [[1, 700]], f); };
  const system =
    'You extend an existing Playwright Page-Object-Model test. Some of its tests are skipped although the application can do it. Automate the SKIPPED part from the OBSERVED WALKTHROUGH.\n' +
    '- Remove the skip / fixme only for a part that you really automate, with every expected result of the test case checked. If the walkthrough does not show how, return no patches and say what is missing.\n' +
    '- Do not change what the passing tests do or check. Keep the skips that depend on hasCredentials.\n' +
    '- Locators and steps live in pages/ classes; the spec only calls page methods. Reuse existing methods. No waitForTimeout, no force, no try/catch around checks.\n' +
    '- A test that edits a record creates its own first (unique name with Date.now()). Data of a test account is put back in a finally block.\n' +
    `- ${LATE_RECORDS}\n` +
    '- "old" is copied exactly from CODE without the "N| " prefix and is unique in the file.\n' +
    'Reply ONLY JSON: {"diagnosis":"<one or two sentences>","patches":[{"file":"<path>","old":"<exact text>","new":"<replacement>"}]}';
  const user =
    `FRAMEWORK:\n${frameworkDigest(root)}\nACCOUNT ROLES: ${rolesText()}\n\nTEST CASE:\n${o.about}\n\nSKIPPED:\n${unfinished(o.before).map((s) => `- ${s.title}: ${s.reason}`).join('\n')}\n\n` +
    `OBSERVED WALKTHROUGH:\n${fitSnapshot(o.seen, 12000)}\n\nCODE:\n${[...o.specs, ...used].map(show).join('\n')}`;
  const reply = parseJson<{ diagnosis?: string; patches?: Patch[] }>(await ask({ model: process.env.AGENT_MODEL_CODE ?? '', system, user, maxTokens: 10_000 }));
  const patches = Array.isArray(reply.patches) ? reply.patches : [];
  if (!patches.length) return restore(reply.diagnosis ?? 'no change proposed.');
  const tx = new Transaction(root);
  const allow: Allow = (rel) => files.includes(rel);
  const baseline = tsErrors(root);
  for (const p of patches) {
    const rel = p.file.replace(/\\/g, '/');
    const before = fs.existsSync(path.join(root, rel)) ? ruleProblems(rel, fs.readFileSync(path.join(root, rel), 'utf8')).length : 0;
    const bad = cheats(p);
    const r = bad.length ? { ok: false, why: `it hides failures (${bad.join(', ')})` } : tx.patch(p, allow, { protectAssertions: true });
    if (!r.ok) return restore(`patch rejected: ${r.why}.`);
    if (ruleProblems(rel, fs.readFileSync(path.join(root, rel), 'utf8')).length > before) return restore('the change breaks a framework rule.');
    console.log(`[healer] PATCHED: ${rel}`);
  }
  if (tsErrors(root) > baseline) return restore('the change has TypeScript errors.');
  if (reply.diagnosis) console.log(`[healer] ${reply.diagnosis}`);
  let after = confirmFailures(root, runTests(root, o.specs, project), project);
  if (after.ok && after.failures.some(healableBy(true))) {
    try {
      await healer({ root, apply: true, files: o.specs, project, first: after, fresh: { about: o.about, seen: o.seen }, maxRounds: 2 });
    } catch (e: any) {
      return restore(`${e.message}`);
    }
    after = confirmFailures(root, runTests(root, o.specs, project), project);
  }
  after = { ...after, passed: after.passed + after.flaky };
  if (!after.ok || after.failed || after.passed <= o.before.passed || after.skipped >= o.before.skipped)
    return restore(`the completed script did not pass (${after.failures[0]?.message.split('\n')[0].slice(0, 200) ?? after.loadError?.slice(0, 200) ?? 'nothing more was verified'}).`);
  console.log('[healer] the skipped part is automated now and passes.');
  return after;
}
