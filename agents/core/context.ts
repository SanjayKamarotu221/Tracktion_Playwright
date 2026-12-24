
import fs from 'fs';
import path from 'path';
import { estimateTokens } from './llm';

/** Rule for the AI: refresh and search again instead of a fixed wait. */
export const LATE_RECORDS =
  "The backend can show a created or changed record late. After create / save, look for it in a page method that refreshes: await expect(async () => { await this.page.reload(); <open the same view again>; <search again>; await expect(row).toBeVisible({ timeout: 2_000 }); }, 'record not listed after 30 s and several refreshes').toPass({ timeout: 30_000, intervals: [2_000] }). Never put create / save inside this block (duplicates) and never refresh while a form is open. Give such tests 120 s.";

const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'constructor', 'function', 'return']);

function read(file: string): string {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function describePage(file: string, root: string): string {
  const src = read(file);
  const cls = src.match(/export class (\w+)(?: extends (\w+))?/);
  if (!cls) return '';

  const locators = [...src.matchAll(/^\s{2}(?:public\s+)?readonly\s+(\w+)/gm)].map((m) => m[1]);

  const methods: string[] = [];
  // 0-2 spaces indent: some methods are written without indentation (e.g. ProjectsPage.captureProjectHealthScreenshot)
  const re = /^[ \t]{0,2}(public\s+|private\s+|protected\s+)?(?:async\s+)?(\w+)(?:<\w+>)?\s*\(((?:[^()]|\([^()]*\))*)\)\s*(?::\s*[^{;]+)?\{/gm;
  for (const m of src.matchAll(re)) {
    const [, visibility, name, params] = m;
    if (KEYWORDS.has(name) || (visibility && !visibility.startsWith('public'))) continue;
    const names = params
      .split(',')
      .map((p) => p.trim().split(/[:=]/)[0].trim())
      .filter(Boolean)
      .join(', ');
    methods.push(`${name}(${names})`);
  }

  const rel = path.relative(root, file).replace(/\\/g, '/');
  return [
    `PAGE ${cls[1]} (${rel})${cls[2] ? ` extends ${cls[2]}` : ''}`,
    `  locators: ${locators.join(', ') || '-'}`,
    `  methods: ${methods.join('; ') || '-'}`,
  ].join('\n');
}

/** Account names of this project: X for every X_EMAIL in .env.example. */
export function accountPrefixes(root = process.cwd()): string[] {
  return [...read(path.join(root, '.env.example')).matchAll(/^([A-Z_]+)_EMAIL=/gm)].map((m) => m[1]);
}

/** Account names used in a spec (hasCredentials('X'), prefix: 'X') that do not exist: such tests are always skipped. */
export function unknownAccounts(content: string, root = process.cwd()): string[] {
  const known = accountPrefixes(root);
  if (!known.length) return [];
  const used = [...content.matchAll(/hasCredentials\(\s*['"](\w+)['"]|[pP]refix\s*:\s*['"](\w+)['"]/g)].map((m) => m[1] ?? m[2]);
  return [...new Set(used)].filter((p) => !known.includes(p));
}

export function frameworkDigest(root = process.cwd()): string {
  const out: string[] = [];

  const pagesDir = path.join(root, 'pages');
  if (fs.existsSync(pagesDir)) {
    for (const f of fs.readdirSync(pagesDir).filter((f) => f.endsWith('.ts')).sort()) {
      const d = describePage(path.join(pagesDir, f), root);
      if (d) out.push(d);
    }
  }

  const fx = read(path.join(root, 'fixtures', 'test-fixtures.ts'));
  const typeBlock = fx.match(/type Pages\s*=\s*\{([\s\S]*?)\}/);
  if (typeBlock) {
    const items = typeBlock[1]
      .split(/[;\n]/)
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    out.push(`FIXTURES (fixtures/test-fixtures.ts): ${items.join(', ')}`);
    out.push(`SPEC IMPORT: import { test, expect } from '<relative>/fixtures/test-fixtures'`);
  }

  // Credentials exports (names only, values never)
  const users = read(path.join(root, 'test-data', 'users.ts'));
  const exportsList = [...users.matchAll(/export (?:const|function) (\w+)/g)].map((m) => m[1]);
  if (exportsList.length)
    out.push(`USERS (test-data/users.ts, values come from .env): ${exportsList.join(', ')}. Use hasCredentials('<PREFIX>') + test.skip for optional accounts.`);
  const accounts = accountPrefixes(root);
  if (accounts.length) out.push(`ACCOUNT PREFIXES (the only valid ones): ${accounts.join(', ')}. USER is the Super Admin account (superAdminUser); there is no SUPER_ADMIN prefix.`);

  const testsDir = path.join(root, 'tests');
  if (fs.existsSync(testsDir)) {
    const specs: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.spec.ts')) specs.push(path.relative(root, p).replace(/\\/g, '/'));
      }
    };
    walk(testsDir);
    out.push(`EXISTING SPECS: ${specs.join(', ') || '-'}`);
  }

  const rules = read(path.join(root, 'agents', 'framework-rules.md')).trim();
  if (rules) out.push(`RULES:\n${rules}`);

  return out.join('\n');
}

export const digestTokens = (digest: string) => estimateTokens(digest);
