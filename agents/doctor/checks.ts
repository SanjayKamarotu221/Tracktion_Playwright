
import fs from 'fs';
import path from 'path';
import { run } from '../core/shell';
import { accountPrefixes, unknownAccounts } from '../core/context';

export type IssueKind = 'conflict' | 'ts' | 'load' | 'env';

export interface Issue {
  kind: IssueKind;
  file: string; 
  line: number; 
  col: number;
  endLine?: number; 
  stray?: boolean; 
  code?: string;
  message: string;
}

export const SCAN_DIRS = ['pages', 'tests', 'fixtures', 'utils', 'test-data', 'reporters', 'agents'];
export const ROOT_FILES = ['playwright.config.ts'];

export function listSourceFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.ts')) out.push(path.relative(root, p).replace(/\\/g, '/'));
    }
  };
  SCAN_DIRS.forEach((d) => walk(path.join(root, d)));
  ROOT_FILES.filter((f) => fs.existsSync(path.join(root, f))).forEach((f) => out.push(f));
  return out;
}

export function checkConflicts(root: string): Issue[] {
  const issues: Issue[] = [];
  for (const file of listSourceFiles(root)) {
    const lines = fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/);
    let open = -1;
    let sep = -1;
    const stray = (i: number, what: string) =>
      issues.push({ kind: 'conflict', file, line: i + 1, col: 1, stray: true, message: `stray conflict marker (${what})` });
    lines.forEach((l, i) => {
      if (/^<{7}(\s|$)/.test(l)) {
        if (open >= 0) stray(open, '<<<<<<<');
        open = i;
        sep = -1;
      } else if (l.trimEnd() === '=======') {
        if (open >= 0 && sep < 0) sep = i;
        else stray(i, '=======');
      } else if (/^>{7}(\s|$)/.test(l)) {
        if (open >= 0 && sep >= 0) {
          issues.push({ kind: 'conflict', file, line: open + 1, col: 1, endLine: i + 1, message: 'unresolved conflict hunk' });
          open = -1;
          sep = -1;
        } else stray(i, '>>>>>>>');
      }
    });
    if (open >= 0) stray(open, '<<<<<<<');
    if (sep >= 0 && open < 0) stray(sep, '=======');
  }
  return issues;
}

// 2) TypeScript compile errors
export function checkTs(root: string): Issue[] {
  
  const r = run('npx --no-install tsc --noEmit --pretty false', root);
  const issues: Issue[] = [];
  for (const l of r.out.split(/\r?\n/)) {
    const m = l.match(/^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/);
    if (m) issues.push({ kind: 'ts', file: m[1].replace(/\\/g, '/'), line: +m[2], col: +m[3], code: m[4], message: m[5] });
  }
  
  if (r.code !== 0 && !issues.length) {
    const msg = r.out.split(/\r?\n/).filter((l) => l.trim()).slice(0, 6).join('\n') || `tsc exited with code ${r.code}`;
    issues.push({ kind: 'ts', file: '', line: 0, col: 0, code: 'TSC', message: `TypeScript check could not run (is "typescript" installed? npm install -D typescript):\n${msg}` });
  }
  return issues;
}


export function checkLoad(root: string): Issue[] {
  const r = run('npx playwright test --list', root);
  if (r.code === 0) return [];
  const msg = r.out.split(/\r?\n/).filter((l) => l.trim()).slice(0, 12).join('\n');
  const loc = msg.match(/((?:tests|pages|fixtures|utils|test-data)[\\/][^:)\s]+\.ts):(\d+)/);
  return [{
    kind: 'load', file: loc ? loc[1].replace(/\\/g, '/') : '', line: loc ? +loc[2] : 0, col: 0, message: msg,
  }];
}


export function checkEnv(root: string): Issue[] {
  const keys = (f: string) =>
    fs.existsSync(path.join(root, f))
      ? fs.readFileSync(path.join(root, f), 'utf8').split(/\r?\n/)
          .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=/)?.[1]).filter(Boolean) as string[]
      : null;
  const example = keys('.env.example');
  const actual = keys('.env');
  if (!example) return [];
  if (!actual) return [{ kind: 'env', file: '.env', line: 0, col: 0, message: '.env file ledu. `copy .env.example .env` chesi values fill cheyyi' }];
  return example.filter((k) => !actual.includes(k))
    .map((k) => ({ kind: 'env' as const, file: '.env', line: 0, col: 0, message: `.env lo ${k} ledu` }));
}

// Specs that use an account name that does not exist: Playwright skips them silently, for ever
export function checkAccounts(root: string): Issue[] {
  return listSourceFiles(root).filter((f) => f.endsWith('.spec.ts')).flatMap((file) =>
    unknownAccounts(fs.readFileSync(path.join(root, file), 'utf8'), root).map((p) => ({
      kind: 'env' as const, file, line: 0, col: 0,
      message: `${file}: account "${p}" does not exist, so its tests are always skipped. Valid: ${accountPrefixes(root).join(', ')}`,
    })));
}

/** Is the application itself up? Saves a hunt for test bugs when it is not. */
export async function checkApp(): Promise<string> {
  const url = process.env.BASE_URL;
  if (!url) return 'APP: BASE_URL is empty in .env';
  const t = Date.now();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const ms = Date.now() - t;
    return `APP: ${r.ok ? 'reachable' : `answers with HTTP ${r.status}`} (${ms}ms${ms > 5000 ? ', SLOW: expect timeouts' : ''})`;
  } catch (e: any) {
    return `APP: NOT reachable (${e?.cause?.code ?? e?.name}). Tests will fail until it is up.`;
  }
}
