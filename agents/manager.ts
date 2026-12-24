import 'dotenv/config';
import fs from 'fs';
import { createHash } from 'crypto';
import { ask, assertLlmConfig, BudgetExceeded, parseJson, redact, usage } from './core/llm';
import path from 'path';
import { frameworkDigest, digestTokens } from './core/context';
import type { ExplorerOptions, ExplorerResult } from './explorer/explorer';
import type { RunResult } from './healer/runner';
import { isStory, jiraKeys, onlyReference, parseStories, rolesIn, saveStory } from './stories';
import { excelFile, extractIds, findScenarios, findSpecs, navigationStep, rolesOf, Scenario, specPathFor, stripIds, toPlanMarkdown, writePlan } from './excel/scenarios';

export type AgentName = 'explorer' | 'healer' | 'doctor';

const AGENTS: Record<AgentName, string> = {
  explorer: 'explore the application, write test plan / new test scripts for the framework',
  healer: 'fix failing tests (locator / xpath changes) and re-run until they pass',
  doctor: 'framework itself is broken: git merge conflicts, compile/TypeScript errors, bad imports, duplicate members, missing env/dependencies, config errors',
};


const RULES: Record<AgentName, RegExp> = {
  doctor: /\b(merge|conflict|rebase|upstream|stash|pull(ed)?|<<<<|compile|tsc|typescript|import|cannot find module|duplicate|does not exist|not assignable|is not a function|syntax|dependency|env|doctor|framework)\b/i,
  healer: /\b(heal|locator|xpath|selector|strict mode|element not found|waiting for (locator|selector)|timeout|fail(ing|ed|s|ure|ures)?|broken tests?|flaky)\b/i,
  explorer: /\b(explore|plan|generate|write|create|new|automate)\b.*\b(test|tests|script|scripts|spec|scenario|scenarios|flow|page|plan)\b|\bexplore\b/i,
};

// "Write / create a test ..." at the start says what is wanted; words like "fails" or "import" later describe the application
const WRITE = /^\s*(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:now\s+)?(?:write|create|generate|automate|build|prepare|make|explore)\b/i;

export function routeByRules(prompt: string): AgentName | null {
  if (isStory(prompt)) {
    // Only the request around the story counts, not the words of the story
    const { instruction } = parseStories(prompt);
    const wanted = (['doctor', 'healer'] as AgentName[]).filter((a) => RULES[a].test(instruction));
    return wanted.length === 1 && !WRITE.test(instruction) ? wanted[0] : 'explorer';
  }
  const opening = prompt.split(/[.!?](?:\s|$)|\n/)[0];
  if (WRITE.test(opening) && RULES.explorer.test(opening)) return 'explorer';
  const hits = (Object.keys(RULES) as AgentName[]).filter((a) => RULES[a].test(prompt));
  return hits.length === 1 ? hits[0] : null; 
}

export const DEFAULT_TASK_FILE = 'agent-tasks/task.md';

/** Request text from a task file (prompt, Jira story, test case ID...). */
export function readTask(file: string): string {
  if (!fs.existsSync(file)) throw new Error(`Task file not found: ${file}`);
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').trim();
  if (!text) throw new Error(`Task file is empty: ${file}. Write your request in it and save.`);
  return text;
}

/** "Hello Manager, ..." greets the agent; without this the explorer would log in with the MANAGER account. */
export const stripGreeting = (text: string) => text.replace(/^\s*(?:(?:hi|hello|hey|dear)\s+)?(?:agent\s+)?manager\s*[,:!]\s*/i, '');

export async function routeByLlm(prompt: string): Promise<AgentName> {
  try {
    assertLlmConfig('fast');
  } catch (e: any) {
    throw new Error(`Could not pick an agent from the words in your request, and AI routing is unavailable.\n${e.message}\nChoose one yourself with --agent=doctor | --agent=healer | --agent=explorer`);
  }
  const system =
    'You are a router. Pick exactly one agent for the request. Reply ONLY JSON: {"agent":"explorer|healer|doctor"}.\n' +
    Object.entries(AGENTS).map(([k, v]) => `- ${k}: ${v}`).join('\n');
  const reply = await ask({
    model: process.env.AGENT_MODEL_FAST ?? '',
    system,
    user: prompt,
    maxTokens: 1000, // one word, plus room for a model that thinks first
    temperature: 0,
  });
  const agent = parseJson<{ agent: AgentName }>(reply).agent;
  if (!(agent in AGENTS)) throw new Error(`Router returned unknown agent: ${agent}`);
  return agent;
}

export async function route(prompt: string, forced?: string): Promise<{ agent: AgentName; via: 'rules' | 'llm' | 'flag'; file?: string }> {
  const file = prompt.match(/[\w./\\-]+\.spec\.ts(?::\d+)?/)?.[0];
  if (forced) {
    if (!(forced in AGENTS)) throw new Error(`Unknown agent "${forced}". Use doctor | healer | explorer`);
    return { agent: forced as AgentName, via: 'flag', file };
  }
  // IDs are removed so they never influence the word rules
  const words = stripIds(prompt);
  const byRules = routeByRules(words);
  if (byRules) return { agent: byRules, via: 'rules', file };
  // Only an ID, no keyword: automate that test case
  if (extractIds(prompt).length && !Object.values(RULES).some((r) => r.test(words))) return { agent: 'explorer', via: 'rules', file };
  return { agent: await routeByLlm(prompt), via: 'llm', file };
}

// --flag and --key=value
export function parseArgs(argv: string[]) {
  const flags: Record<string, string | true> = {};
  const words: string[] = [];
  for (const a of argv) {
    const m = a.match(/^--([\w-]+)(?:=(.*))?$/);
    if (m) flags[m[1]] = m[2] ?? true;
    else words.push(a);
  }
  const str = (k: string) => (typeof flags[k] === 'string' ? (flags[k] as string) : undefined);
  return { prompt: words.join(' ').trim(), flags, str, has: (k: string) => k in flags };
}

const HELP = `Usage: npx tsx agents/manager.ts "<your request>" [options]
       npx tsx agents/manager.ts --task [options]      (request is read from agent-tasks/task.md)
       npx tsx agents/manager.ts --digest

Agents (picked from your words, or force with --agent=...):
  doctor    framework broken: merge conflicts, compile errors, imports, missing .env keys
  healer    failing tests because a locator changed (runs tests, fixes locators, re-runs)
  explorer  explore the app and write a test plan + page-object code + spec

Options:
  --again            ask the AI again about a failure it could not repair before
  --auto             do everything alone: read the task file, pick the agent, write, run, heal locators
  --apply            make changes (default is a dry run that changes no code)
  --dry              only show which agent would be used
  --agent=NAME       force doctor | healer | explorer
  --task[=FILE]      read the request from a file (default agent-tasks/task.md)
  --excel=FILE       workbook for test case IDs (default TEST_CASES_FILE in .env)
  --project=NAME     Playwright project for healer/explorer runs (default chromium)
  --role=ROLE        explorer login account: USER ADMIN MANAGER EMPLOYEE LEAD LEADERSHIP none
  --url=/path        explorer start page (relative to BASE_URL)
  --headed           explorer: show the browser
  --fresh            explorer: ignore the saved proposal and generate again
  --run              explorer: run the new spec after applying
  --capture-only     explorer: only open the page and save its snapshot/screenshot (no LLM)
  --llm-status       show whether OpenRouter is configured (prints no secrets)

Examples:
  npx tsx agents/manager.ts "check framework after merge"
  npx tsx agents/manager.ts "heal tests/login.spec.ts" --apply
  npx tsx agents/manager.ts "explore the Projects page and write tests for project health update" --role=admin`;

const LAST_RUN = path.join('agents', 'output', 'last-run.json');
function rememberSpecs(specs: string[]) {
  if (!specs.length) return;
  fs.mkdirSync(path.dirname(LAST_RUN), { recursive: true });
  fs.writeFileSync(LAST_RUN, JSON.stringify({ specs }));
}
/** "Lead test is failing" names no test: use the one worked on last. Never silently run (and "heal") the whole suite. */
function specsFromContext(prompt: string): string[] | undefined {
  if (/\b(all|every|entire|whole|full|complete)\b[^.]*\b(tests?|specs?|suite|scripts?|cases?)\b/i.test(prompt)) return undefined;
  const named = [...new Set(jiraKeys(prompt).flatMap((k) => findSpecs(k)))];
  if (named.length) return named;
  let specs: string[] = [];
  try {
    specs = (JSON.parse(fs.readFileSync(LAST_RUN, 'utf8')).specs as string[]).filter((s) => fs.existsSync(s));
  } catch { /* no earlier run */ }
  if (!specs.length)
    throw new Error('Which test should be healed? Add the test case ID (TC-SMO-039) or the spec file name to the request, or write "all tests".');
  console.log(`[manager] no test named in the request: using the last one, ${specs.join(', ')} (write an ID, a file name or "all tests" to choose)`);
  return specs;
}

const NEVER_PASSED = path.join('agents', 'output', 'never-passed.json');
const neverPassed = (): string[] => {
  try { return JSON.parse(fs.readFileSync(NEVER_PASSED, 'utf8')); } catch { return []; }
};
/** Scripts the explorer wrote that did not pass yet: they may still be corrected freely, a script that passed once may not. */
function trackNew(specs: string[], passed: boolean) {
  const list = new Set(neverPassed());
  specs.forEach((s) => (passed ? list.delete(s) : list.add(s)));
  fs.mkdirSync(path.dirname(NEVER_PASSED), { recursive: true });
  fs.writeFileSync(NEVER_PASSED, JSON.stringify([...list]));
}

/** Last result, for the summary of a run with several test cases / stories. */
let verdict = '';

/** Final word on a spec: only a real pass counts, anything else sets a failing exit code. */
export async function conclude(specs: string[], res: RunResult) {
  const { printSkips, reasonLines } = await import('./healer/runner');
  const { explain } = await import('./healer/healer');
  const { notCoveredOf } = await import('./explorer/explorer');
  const name = specs.join(', ') || 'all tests';
  const short = (s: string) => path.basename(s).replace(/\.spec\.ts.*$/, '');
  const gaps = specs.flatMap((s) => (notCoveredOf(s) ?? []).map((n) => `${short(s)}: ${n}`));
  verdict = !res.ok ? 'COULD NOT RUN' : res.failed ? 'FAILED' : !res.passed ? 'NOTHING VERIFIED' : res.skipped || gaps.length ? 'PARTLY DONE' : 'PASSED';
  if (res.ok && res.passed && !res.failed && !res.skipped) {
    if (gaps.length) {
      process.exitCode = 1;
      console.log(`[manager] RESULT: PARTLY DONE. What is automated passes (${res.passed}), but this is not checked: ${name}`);
      gaps.forEach((g) => console.log(`   - ${redact(g)}`));
    } else console.log(`[manager] RESULT: PASSED (${res.passed}) ${name}`);
    const unknown = specs.filter((s) => notCoveredOf(s) === null || (notCoveredOf(s) === undefined && /^tests\/(excel|stories)\//.test(s))).map(short);
    if (unknown.length) console.log(`[manager] NOTE: coverage was not recorded for ${unknown.join(', ')}. Compare the script with the test case yourself.`);
    if (res.flaky) console.log(`[manager] NOTE: ${res.flaky} of them failed at first and passed when run again (see [unstable] above): slow or overloaded app, not a test problem.`);
    return;
  }
  process.exitCode = 1;
  if (!res.ok) console.log(`[manager] RESULT: COULD NOT RUN ${name}\n${res.loadError}`);
  else {
    console.log(`[manager] RESULT: ${res.failed ? 'FAILED' : res.passed ? 'PARTLY DONE' : 'NOTHING VERIFIED'} (passed=${res.passed} failed=${res.failed} skipped=${res.skipped}) ${name}`);
    printSkips(res);
    gaps.forEach((g) => console.log(`   - [not covered] ${redact(g)}`));
    for (const f of res.failures) {
      console.log(`   - [failed: ${f.kind}] ${f.title}  (${f.specFile}:${f.specLine})`);
      console.log(`       reason: ${reasonLines(f.message).join('\n               ')}`);
      if (f.locator) console.log(`       element not found or not unique: ${f.locator}`);
      if (f.frame) console.log(`       code: ${f.frame.file}:${f.frame.line}`);
      explain(f).forEach((l, i) => console.log(`       ${i ? '              ' : 'what it means:'} ${redact(l)}`));
      console.log(`       watch it:      npx playwright test ${f.specFile}:${f.specLine} --project=${f.project} --headed --workers=1`);
    }
  }
}

const FINISHED = path.join('agents', 'output', 'skips-tried.json');
/** A script that passes but skips a part of the test case is not done: perform that part in the browser and add it. */
async function finishSkips(specs: string[], res: RunResult, project: string, scenario: { id: string; text: string; role?: string }): Promise<RunResult> {
  const { unfinished, completeSkipped } = await import('./healer/healer');
  const open = unfinished(res);
  if (!open.length) return res;
  // Tried before with the same script and the same accounts: the answer would be the same, so it is not paid for again
  const { rolesText } = await import('./core/roles');
  const state = createHash('sha1').update(specs.map((s) => fs.readFileSync(s, 'utf8')).join('') + rolesText()).digest('hex');
  let tried: Record<string, string> = {};
  try { tried = JSON.parse(fs.readFileSync(FINISHED, 'utf8')); } catch { /* first time */ }
  if (tried[scenario.id] === state) {
    console.log('[manager] the skipped part was already tried with this script and these accounts: not paid for again');
    return res;
  }
  console.log(`[manager] ${open.length} test(s) are skipped although the account exists: trying to complete them`);
  const { observe } = await import('./explorer/explorer');
  const { pickRole } = await import('./explorer/browse');
  const role = pickRole(open[0].title) ?? 'USER';
  try {
    const key = role === scenario.role ? scenario.id : `${scenario.id}-${role}`;
    const about = `${scenario.text}\n\nIMPORTANT NOW (not automated yet): ${open.map((s) => s.title).join('; ')}`;
    const seen = await observe(key, about, role, path.join('agents', 'output'));
    if (!seen?.complete) console.log('[manager] the walkthrough could not perform this part, so no script is written for it');
    else res = await completeSkipped({ specs, before: res, about: scenario.text, seen: seen.transcript, project });
  } catch (e: any) {
    console.log(`[manager] not completed: ${e.message}`);
    if (/limit/i.test(e.message)) return res; // stopped by the budget: may be tried again next time
  }
  fs.mkdirSync(path.dirname(FINISHED), { recursive: true });
  fs.writeFileSync(FINISHED, JSON.stringify({ ...tried, [scenario.id]: state }));
  return res;
}

export async function runAndHeal(specs: string[], project = 'chromium', first?: RunResult, fresh?: { about: string; seen: string }, scenario?: { id: string; text: string; role?: string }) {
  const { runTests, confirmFailures, proveStable, PROOF_RUNS } = await import('./healer/runner');
  rememberSpecs(specs);
  const code = () => [...specs, ...fs.readdirSync('pages').map((f) => `pages/${f}`)].map((f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '')).join('\n');
  const isNew = !!fresh || specs.some((s) => neverPassed().includes(s));
  const codeBefore = code();
  const start = first ?? runTests(process.cwd(), specs, project);
  let res: RunResult = 'unstable' in start ? start : confirmFailures(process.cwd(), start, project);
  res = { ...res, passed: res.passed + res.flaky };
  if (res.ok && res.failures.some((f) => f.kind === 'locator' || f.kind === 'other' || (fresh && (f.kind === 'assertion' || f.kind === 'data')))) {
    console.log('[manager] handing over to the healer');
    const { healer } = await import('./healer/healer');
    try {
      await healer({ apply: true, files: specs, project, first: res, fresh });
    } catch (e: any) {
      console.log(`[manager] healer stopped: ${e.message}`);
    }
    res = confirmFailures(process.cwd(), runTests(process.cwd(), specs, project), project);
    res = { ...res, passed: res.passed + res.flaky };
  }
  if (scenario && res.ok && !res.failed) res = await finishSkips(specs, res, project, scenario);
  // New or corrected code: one pass is not a proof
  if (specs.length && res.ok && res.passed && !res.failed && (isNew || code() !== codeBefore)) {
    const proof = proveStable(process.cwd(), specs, project);
    if (proof.ok && proof.passed && !proof.failed) console.log(`[manager] proof: passed ${PROOF_RUNS} times in a row`);
    else {
      console.log(`[manager] NOT STABLE: it passed at first, but not ${PROOF_RUNS} times in a row (passed=${proof.passed} failed=${proof.failed}). The script stays, but it is not done.`);
      res = proof;
    }
  }
  if (isNew || res.passed) trackNew(specs, !!res.ok && !!res.passed && !res.failed);
  await conclude(specs, res);
}

/**
 * --auto: walk through the test case, write the script, run it. A proposal that breaks a rule goes back to the AI with the
 * reason. A script that runs but fails is corrected with small patches (much cheaper than writing it again).
 */
async function exploreAlone(o: ExplorerOptions) {
  const { explorer, walkOf } = await import('./explorer/explorer');
  const { confirmFailures } = await import('./healer/runner');
  const attempts = 3;
  let feedback: string | undefined;
  let unreadable = 0;
  for (let i = 1; i <= attempts; i++) {
    let r: ExplorerResult;
    try {
      r = await explorer({ ...o, apply: true, run: true, fresh: true, walk: true, feedback });
    } catch (e: any) {
      // Unreadable AI reply: ask again, once. Everything else (login, budget, API key) is a real stop.
      if (!(e instanceof SyntaxError) && !/^No JSON found/.test(e.message)) throw e;
      if (++unreadable > 1) throw new Error(`The AI sent an unreadable reply twice. Stopped, so it does not cost more. ${e.message}`);
      r = { status: 'rejected', why: `Reply was not valid JSON: ${e.message}` };
    }
    if (r.status === 'applied' && r.specs?.length) {
      const run = r.run && confirmFailures(process.cwd(), r.run, o.project);
      const about = o.scenario?.text ?? o.prompt;
      return runAndHeal(r.specs, o.project, run, { about, seen: o.scenario ? walkOf(o.scenario.id) : '' }, o.scenario && { id: o.scenario.id, text: about, role: o.role });
    }
    if (r.status === 'question') {
      verdict = 'YOUR ANSWER IS NEEDED';
      process.exitCode = 1;
      console.log(`[manager] RESULT: YOUR ANSWER IS NEEDED. The test case is not clear, so no script was written:\n   - ${redact(r.why ?? '').split('\n').join('\n   - ')}\n   Write the answer directly under this story / request in ${DEFAULT_TASK_FILE} (or correct the Excel) and run again.`);
      return;
    }
    if (r.status !== 'rejected') {
      process.exitCode = 1;
      console.log(`[manager] RESULT: NO TEST CREATED. ${r.why ?? 'The proposal has no spec.'}`);
      return;
    }
    feedback = r.why;
    console.log(`[manager] attempt ${i}/${attempts} rejected: ${r.why}`);
  }
  process.exitCode = 1;
  console.log('[manager] RESULT: NO TEST CREATED. Every proposal was rejected, nothing was changed.');
}

/** --auto: a broken framework or an app that is down is found here for free, before any AI call or long test run. */
async function preflight(agent: AgentName, roles: string[] = []): Promise<boolean> {
  const { checkApp, checkConflicts, checkTs } = await import('./doctor/checks');
  const root = process.cwd();
  const broken = () => { const c = checkConflicts(root); return c.length ? c : checkTs(root); };
  if (agent !== 'doctor' && broken().length) {
    console.log('[manager] the framework itself is broken: calling the doctor first');
    const { doctor } = await import('./doctor/doctor');
    await doctor({ apply: true });
    if (broken().length) {
      console.log('[manager] RESULT: STOPPED. The doctor could not repair everything (see above).');
      return false;
    }
  }
  const app = await checkApp();
  console.log(`[manager] check: framework OK, ${app}`);
  if (agent !== 'doctor' && /NOT reachable|is empty/.test(app)) {
    console.log('[manager] RESULT: STOPPED. The application is not available, so nothing can be written or healed now.');
    return false;
  }
  if (agent !== 'doctor') {
    const { readRoles, rolesText, roleProblems } = await import('./core/roles');
    await readRoles().catch(() => undefined);
    console.log(`[manager] accounts: ${rolesText() || 'roles could not be read, continuing without them'}`);
    const { accountPrefixes } = await import('./core/context');
    const absent = accountPrefixes().filter((p) => !process.env[`${p}_EMAIL`] || !process.env[`${p}_PASSWORD`]);
    if (absent.length) console.log(`[manager] not filled in .env: ${absent.join(', ')} (tests that need them are skipped)`);
    const wrong = roleProblems(roles);
    if (wrong.length) {
      console.log(`[manager] RESULT: STOPPED, nothing was spent. This test case needs the right login:\n   - ${wrong.join('\n   - ')}\n   Correct it in .env (or in the application) and run again.`);
      return false;
    }
  }
  return true;
}

/** One test case or story to automate. */
interface Item {
  id: string; title: string; text: string; prompt: string; specPath: string; roles: string[]; existing: string[]; save: () => void;
  navigation?: string; story?: boolean;
}

async function main() {
  const { prompt: typed, str, has } = parseArgs(process.argv.slice(2));
  if (has('llm-status')) {
    // Values print cheyyadu: ready / not configured matrame
    try {
      assertLlmConfig('code');
      assertLlmConfig('fast');
      console.log(`[manager] LLM: ready (OpenRouter; fast=${process.env.AGENT_MODEL_FAST}, code=${process.env.AGENT_MODEL_CODE})`);
    } catch (e: any) {
      console.log(`[manager] LLM: not configured\n${e.message.split('\n').slice(1).join('\n')}`);
    }
    return;
  }
  if (has('digest')) {
    const d = frameworkDigest();
    console.log(d);
    console.log(`\n[digest] ${d.length} chars ~ ${digestTokens(d)} tokens`);
    return;
  }
  const auto = has('auto');
  const useTask = has('task') || (auto && !typed);
  if ((!typed && !useTask) || has('help')) {
    console.log(HELP);
    return;
  }
  const taskFile = str('task') ?? DEFAULT_TASK_FILE;
  if (useTask) console.log(`[manager] task file: ${taskFile}`);
  const prompt = stripGreeting([useTask ? readTask(taskFile) : '', typed].filter(Boolean).join('\n\n'));

  // A pasted story is split and handled like a test case. An Excel ID in the request wins.
  const parsed = parseStories(prompt);
  // Test case IDs: steps come from Excel. Printed before routing, so they show even when no agent can be picked.
  const ids = extractIds(prompt);
  const scenarios: Scenario[] = ids.length ? await findScenarios(ids, excelFile(str('excel'))) : [];
  const stories = ids.length ? [] : parsed.stories;
  if (has('dry')) scenarios.forEach((s) => console.log(`\n${toPlanMarkdown(s)}`));
  if (stories.length) {
    console.log(`[manager] ${stories.length} ${stories.length > 1 ? 'stories' : 'story'} found:`);
    stories.forEach((s) => console.log(`   - ${s.id}: ${s.title}  (roles: ${s.roles.join(', ') || 'none named, Super Admin is used'}) -> ${s.specPath}`));
  }

  const decision = await route(prompt, str('agent'));
  console.log(`[manager] agent=${decision.agent} (via ${decision.via})${decision.file ? ` file=${decision.file}` : ''}`);
  if (decision.agent === 'explorer' && !ids.length && onlyReference(prompt)) {
    process.exitCode = 1;
    console.log(`[manager] RESULT: STORY TEXT IS MISSING. The request has only a Jira key or link (${jiraKeys(prompt).join(', ') || 'link'}), and this command cannot open Jira.\n   Paste the story with its acceptance criteria into ${DEFAULT_TASK_FILE}, or use /manager in Claude Code, which can read Jira when it is connected.`);
    return;
  }
  if (has('dry')) return;

  const rolesNeeded = str('role') ? [str('role')!.toUpperCase()] : [...new Set(scenarios.length ? scenarios.flatMap((s) => (rolesOf(s).length ? rolesOf(s) : ['USER'])) : stories.length ? stories.flatMap((s) => (s.roles.length ? s.roles : ['USER'])) : rolesIn(prompt))];
  if (auto) assertLlmConfig('code'); // fail before any browser or test run
  if (auto && !(await preflight(decision.agent, rolesNeeded))) {
    process.exitCode = 1;
    return;
  }
  const apply = has('apply') || auto;
  try {
    if (decision.agent === 'doctor') {
      const { doctor } = await import('./doctor/doctor');
      await doctor({ apply });
    } else if (decision.agent === 'healer') {
      const { healer } = await import('./healer/healer');
      let files: string[] | undefined;
      if (scenarios.length && !decision.file) {
        const none = scenarios.filter((s) => !findSpecs(s.id).length).map((s) => s.id);
        if (none.length) throw new Error(`No spec automates ${none.join(', ')} yet. Create it first with --agent=explorer.`);
        files = [...new Set(scenarios.flatMap((s) => findSpecs(s.id)))];
      } else if (!decision.file) files = specsFromContext(prompt);
      if (auto) {
        await runAndHeal(files ?? (decision.file ? [decision.file] : []), str('project'));
        return;
      }
      await healer({ apply, file: decision.file, files, project: str('project') });
    } else {
      const { explorer } = await import('./explorer/explorer');
      const common = {
        prompt,
        apply,
        url: str('url'),
        project: str('project'),
        run: has('run'),
        fresh: has('fresh'),
        captureOnly: has('capture-only'),
        headed: has('headed'),
      };
      const explore = async (o: Parameters<typeof explorer>[0]) => {
        if (auto) await exploreAlone(o);
        else await explorer(o);
      };
      const items: Item[] = [
        ...scenarios.map((s): Item => ({
          id: s.id, title: s.title, text: toPlanMarkdown(s), prompt, specPath: specPathFor(s.id), navigation: navigationStep(s), roles: rolesOf(s), existing: findSpecs(s.id),
          save: () => console.log(`[manager] steps from Excel -> ${writePlan(s)}`),
        })),
        ...stories.map((s): Item => ({
          id: s.id, title: s.title, text: s.text, prompt: parsed.instruction || 'Write test scripts for this user story.', specPath: s.specPath, roles: s.roles, story: true,
          existing: fs.existsSync(s.specPath) ? [s.specPath] : [],
          save: () => {
            const { file, changed } = saveStory(s);
            console.log(`[manager] story -> ${file}`);
            if (changed) console.log(`[manager] WARNING: the text of ${s.id} is different from ${file}. The script still checks the old text. To write it again, delete ${file} and ${s.specPath}.`);
          },
        })),
      ];
      if (!items.length) {
        const roles = rolesIn(prompt);
        await explore({ ...common, role: str('role') ?? roles[0], roles: str('role') ? undefined : roles });
      }
      const summary: string[] = [];
      let stopped = '';
      for (const s of items) {
        if (stopped) { summary.push(`${s.id}: NOT STARTED (${stopped})`); continue; }
        verdict = 'NO TEST CREATED';
        try {
          await one(s);
        } catch (e: any) {
          if (items.length === 1) throw e;
          // One problem must not hide the results of the others
          process.exitCode = 1;
          verdict = `STOPPED: ${String(e.message).split('\n')[0]}`;
          console.log(`[manager] ${s.id}: ${e.message}`);
          if (e instanceof BudgetExceeded) stopped = 'the AI budget of this run is used up, run it again for the rest';
        }
        summary.push(`${s.id}: ${verdict}`);
      }
      if (auto && items.length > 1) console.log(`\n[manager] SUMMARY\n${summary.map((l) => `   - ${l}`).join('\n')}`);

      async function one(s: Item) {
        console.log(`\n[manager] ${s.id}: ${s.title}`);
        const role = str('role') ?? s.roles.find((r) => r !== 'NONE') ?? 'USER';
        if (s.story) s.save();
        if (s.existing.length) {
          console.log(`[manager] already automated in ${s.existing.join(', ')} (not overwritten)`);
          if (!auto) return;
          let fresh: { about: string; seen: string } | undefined;
          if (s.existing.every((x) => neverPassed().includes(x))) {
            console.log('[manager] this script never passed yet: correcting it with what really happens in the browser');
            const { observe } = await import('./explorer/explorer');
            const w = await observe(s.id, s.text, role, path.join('agents', 'output'), has('headed'));
            fresh = { about: s.text, seen: w?.transcript ?? '' };
          }
          await runAndHeal(s.existing, str('project'), undefined, fresh, { id: s.id, text: s.text, role: fresh ? role : undefined });
          return;
        }
        if (!s.story) s.save();
        if (s.roles.length > 1 && !str('role')) console.log(`[manager] roles in this test case: ${s.roles.join(', ')}; each one is captured`);
        await explore({
          ...common,
          prompt: s.prompt,
          role: str('role') ?? s.roles[0],
          roles: str('role') ? undefined : s.roles,
          scenario: { id: s.id, text: s.text, specPath: s.specPath, navigation: s.navigation, story: s.story },
        });
      }
    }
  } finally {
    if (usage.calls) console.log(`[manager] LLM usage: ${usage.calls} call(s), ${usage.tokens} tokens, $${usage.costUsd.toFixed(5)}`);
  }
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
