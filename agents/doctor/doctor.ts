import fs from 'fs';
import path from 'path';
import { ask, parseJson } from '../core/llm';
import { frameworkDigest } from '../core/context';
import { checkAccounts, checkApp, checkConflicts, checkEnv, checkLoad, checkTs, checkWorkflow, Issue } from './checks';
import { doctorAllow, fixDidYouMean, fixRelativeImports, fixStrayMarkers, missingPackages, Patch } from './fixes';
import { Transaction } from '../core/patch';


const STAGE_RANK: Record<string, number> = { conflict: 0, ts: 1, load: 2 };
function improved(before: Issue[], after: Issue[]): boolean {
  if (!after.length) return true;
  const rb = STAGE_RANK[before[0]?.kind] ?? 0;
  const ra = STAGE_RANK[after[0].kind] ?? 0;
  if (ra !== rb) return ra > rb;
  return score(after) < score(before);
}

export interface DoctorOptions { root?: string; apply?: boolean; maxRounds?: number }


function collect(root: string): { actionable: Issue[]; envIssues: Issue[] } {
  const envIssues = [...checkEnv(root), ...checkAccounts(root), ...checkWorkflow(root)];
  const conflicts = checkConflicts(root);
  if (conflicts.length) return { actionable: conflicts, envIssues };
  const ts = checkTs(root);
  if (ts.length) return { actionable: ts, envIssues };
  return { actionable: checkLoad(root), envIssues };
}


const score = (issues: Issue[]) =>
  issues.reduce((n, i) => n + (i.kind === 'conflict' || /^TS1\d{3}$/.test(i.code ?? '') ? 100 : 1), 0);

function excerpt(root: string, file: string, issues: Issue[]): string {
  const lines = fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/);
  const ranges = issues.filter((i) => i.line > 0).map((i) => [Math.max(1, i.line - 15), Math.min(lines.length, (i.endLine ?? i.line) + 15)]);
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: number[][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  return merged.map(([a, b]) => `--- ${file} lines ${a}-${b} ---\n${lines.slice(a - 1, b).join('\n')}`).join('\n');
}

async function llmFix(root: string, file: string, issues: Issue[], feedback = ''): Promise<Patch[]> {
  const system =
    'You fix TypeScript errors in a Playwright Page-Object framework. Make the MINIMAL change. ' +
    'Never change test assertions or business logic. For duplicate members keep one (prefer the upstream/first definition) ' +
    'and delete the other. Reply ONLY JSON: {"patches":[{"file":"<path>","old":"<exact text copied from the excerpt, must be unique>","new":"<replacement>"}]}';
  const user =
    `FRAMEWORK:\n${frameworkDigest(root)}\n\nERRORS in ${file}:\n` +
    issues.slice(0, 8).map((i) => `- line ${i.line}${i.endLine ? `-${i.endLine}` : ''}: ${i.code ?? i.kind} ${i.message}`).join('\n') +
    `\n\nCODE:\n${excerpt(root, file, issues)}` +
    (feedback ? `\n\nYOUR PREVIOUS PATCH WAS TAKEN BACK because it led to:\n${feedback}\nFix the real cause.` : '');
  const reply = await ask({ model: process.env.AGENT_MODEL_CODE ?? '', system, user, maxTokens: 5000 });
  return parseJson<{ patches: Patch[] }>(reply).patches ?? [];
}

export async function doctor(opts: DoctorOptions = {}): Promise<void> {
  const root = opts.root ?? process.cwd();
  const apply = !!opts.apply;
  console.log(`[doctor] ${await checkApp()}`);
  let prevScore = Infinity;
  let prevStage = '';
  let feedback = '';

  for (let round = 1; round <= (opts.maxRounds ?? 5); round++) {
    const { actionable, envIssues } = collect(root);
    envIssues.forEach((e) => console.log(`[doctor] ENV: ${e.message}`));

    if (!actionable.length) {
      console.log(`[doctor] round ${round}: framework healthy (no conflict / compile / load errors).`);
      return;
    }
    console.log(`[doctor] round ${round}: ${actionable.length} issue(s) -> ${[...new Set(actionable.map((i) => i.kind))].join(', ')}`);
    actionable.slice(0, 12).forEach((i) => console.log(`   - ${i.file}:${i.line} ${i.code ?? i.kind}: ${i.message.split('\n')[0].slice(0, 110)}`));

    
    const stage = actionable[0].kind;
    if (stage !== prevStage) prevScore = Infinity;
    prevStage = stage;
    if (score(actionable) >= prevScore) {
      console.log('[doctor] No progress since last round, stopping.');
      return;
    }
    prevScore = score(actionable);

    const pkgs = missingPackages(actionable);
    if (pkgs.length) console.log(`[doctor] Missing package(s): run  npm install ${pkgs.join(' ')}`);

    if (!apply) {
      console.log('[doctor] DRY RUN: nothing was changed. Add --apply to fix.');
      return;
    }

   
    const free = [
      ...fixStrayMarkers(root, actionable),
      ...fixDidYouMean(root, actionable),
      ...fixRelativeImports(root, actionable),
    ];
    free.forEach((f) => console.log(`[doctor] FIXED (free): ${f}`));
    if (free.length) continue; 

    
    const fixable = actionable.filter((i) => i.file && doctorAllow(i.file) && !(i.code === 'TS2307' && /module '[^.]/.test(i.message)));
    const files = [...new Set(fixable.map((i) => i.file))];
    
    const tx = new Transaction(root);
    let applied = 0;
    try {
      for (const file of files.slice(0, 5)) {
        const patches = await llmFix(root, file, fixable.filter((i) => i.file === file), feedback);
        for (const p of patches) {
          const r = tx.patch(p, doctorAllow);
          console.log(r.ok ? `[doctor] PATCHED (llm): ${p.file}` : `[doctor] patch rejected: ${r.why}`);
          if (r.ok) applied++;
        }
      }
    } catch (e: any) {
      
      tx.rollback();
      throw e;
    }
    if (!applied) {
      console.log('[doctor] Nothing more can be fixed automatically. Remaining issues need your attention.');
      return;
    }

    
    const afterIssues = collect(root).actionable;
    if (!improved(actionable, afterIssues)) {
      tx.rollback();
      console.log(`[doctor] LLM patches made things worse/same (score ${score(actionable)} -> ${score(afterIssues)}). ROLLED BACK.`);
      if (feedback) return;
      feedback = afterIssues.slice(0, 6).map((i) => `${i.file}:${i.line} ${i.code ?? i.kind}: ${i.message.split('\n')[0]}`).join('\n');
      prevScore = Infinity; // same issues again on purpose: second and last try, now with the reason
      continue;
    }
    console.log(`[doctor] LLM patches kept: ${tx.files.join(', ')}`);
  }
  console.log('[doctor] Max rounds reached. Run again to continue.');
}
