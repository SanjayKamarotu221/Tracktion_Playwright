
import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';

export interface Step { action: string; expected?: string }
export interface Scenario {
  id: string;
  title: string;
  module?: string;
  priority?: string;
  precondition?: string;
  testData?: string;
  steps: Step[];
  expected?: string; 
}


const SYNONYMS: Record<string, string[]> = {
  id: ['test case id', 'testcase id', 'tc id', 'tc no', 'tc#', 'scenario id', 'test id', 'backlog id', 'id', 'sno', 's.no'],
  title: ['test scenario', 'scenario', 'test case name', 'test case title', 'test case', 'title', 'summary', 'scenario name', 'name', 'description'],
  steps: ['test steps', 'steps', 'step', 'procedure', 'actions', 'test procedure', 'step description'],
  expected: ['expected result', 'expected results', 'expected', 'expected outcome', 'expectation'],
  precondition: ['preconditions', 'precondition', 'pre-condition', 'pre condition', 'prerequisite', 'prerequisites'],
  module: ['module', 'user story feature', 'feature', 'area', 'suite', 'component'],
  priority: ['priority', 'severity'],
  testData: ['test data', 'data', 'input data'],
};

const norm = (s: string) => s.toLowerCase().replace(/[_\-\s]+/g, ' ').replace(/[^a-z0-9# .]/g, '').replace(/ +/g, ' ').trim();

function cellText(cell: ExcelJS.Cell): string {
  const t = (cell.text ?? '').toString();
  return t.replace(/\r\n/g, '\n').trim();
}

function mapHeaders(row: ExcelJS.Row): Record<string, number> {
  const map: Record<string, number> = {};
  row.eachCell((cell, col) => {
    const h = norm(cellText(cell));
    if (!h) return;
    for (const [field, names] of Object.entries(SYNONYMS)) {
      if (!(field in map) && names.includes(h)) map[field] = col;
    }
  });
  return map;
}

// "1. Open login" / "Step 2: click" / "- click" => clean action text
const stripNumbering = (line: string) => line.replace(/^\s*(?:step\s*)?\d+\s*[.):-]\s*/i, '').replace(/^\s*[-*•]\s*/, '').trim();
const splitLines = (text: string) => text.split('\n').map(stripNumbering).filter(Boolean);

export async function loadScenarios(file: string, sheetName?: string): Promise<Scenario[]> {
  if (!fs.existsSync(file)) throw new Error(`Excel file not found: ${file}`);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);

  const sheets = sheetName ? [wb.getWorksheet(sheetName)].filter(Boolean) as ExcelJS.Worksheet[] : wb.worksheets;
  if (!sheets.length) throw new Error(`Sheet "${sheetName}" not found. Available: ${wb.worksheets.map((w) => w.name).join(', ')}`);

  const scenarios: Scenario[] = [];
  for (const ws of sheets) {
    
    let headerRow = 0;
    let cols: Record<string, number> = {};
    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
      const m = mapHeaders(ws.getRow(r));
      if (Object.keys(m).length >= 2 && (m.steps || m.title)) { headerRow = r; cols = m; break; }
    }
    if (!headerRow) continue;

    const get = (row: ExcelJS.Row, f: string) => (cols[f] ? cellText(row.getCell(cols[f])) : '');
    let current: Scenario | null = null;
    const perStepExpected: string[] = [];

    const finish = () => {
      if (!current) return;
      
      current.steps.forEach((s, i) => { if (perStepExpected[i]) s.expected = perStepExpected[i]; });
      scenarios.push(current);
      current = null;
      perStepExpected.length = 0;
    };

    for (let r = headerRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const id = get(row, 'id');
      const title = get(row, 'title');
      const steps = get(row, 'steps');
      const expected = get(row, 'expected');
      if (!id && !title && !steps && !expected) continue; // empty row

      
      const startsNew = !!id || (!!title && !current);
      if (startsNew) {
        finish();
        current = {
          id: id || `ROW${r}`,
          title: title || id,
          module: get(row, 'module') || ws.name,
          priority: get(row, 'priority') || undefined,
          precondition: get(row, 'precondition') || undefined,
          testData: get(row, 'testData') || undefined,
          steps: [],
        };
      }
      if (!current) continue;

      const stepLines = splitLines(steps);
      const expLines = expected ? expected.split('\n').map(stripNumbering).filter(Boolean) : [];
      const base = current.steps.length;
      stepLines.forEach((a) => current!.steps.push({ action: a }));

      if (stepLines.length > 1 && expLines.length === stepLines.length) {
        expLines.forEach((e, i) => (perStepExpected[base + i] = e)); // 1:1 mapping
      } else if (stepLines.length === 1 && expected) {
        perStepExpected[base] = expLines.join(' ');             // one-row-per-step layout
      } else if (expected) {
        current.expected = [current.expected, expLines.join(' ')].filter(Boolean).join(' ');
      }
    }
    finish();
  }
  return scenarios;
}

const slug = (s: string) => s.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');

/** Where the generated spec of a test case lives. */
export const specPathFor = (id: string) => `tests/excel/${slug(id)}.spec.ts`;

const ID = /\bTC-([A-Z]{2,5})-(\d{1,4})\b/gi;
const ID_RANGE = /\bTC-([A-Z]{2,5})-(\d{1,4})\s*(?:to|through|-|\.\.)\s*(?:TC-([A-Z]{2,5})-)?(\d{1,4})\b/gi;
const makeId = (suite: string, n: string | number) => `TC-${suite.toUpperCase()}-${String(n).padStart(3, '0')}`;

/** Test case IDs in a request: "TC-SMO-001, TC-REG-004" or a range "TC-SMO-001 to TC-SMO-003". */
export function extractIds(text: string): string[] {
  const ids: string[] = [];
  const rest = text.replace(ID_RANGE, (all, suite: string, from: string, suite2: string | undefined, to: string) => {
    if ((suite2 && suite2.toUpperCase() !== suite.toUpperCase()) || +to < +from) throw new Error(`Invalid test case range: "${all}"`);
    for (let n = +from; n <= +to; n++) ids.push(makeId(suite, n));
    return ' ';
  });
  for (const m of rest.matchAll(ID)) ids.push(makeId(m[1], m[2]));
  return [...new Set(ids)];
}

export const stripIds = (text: string) => text.replace(ID_RANGE, ' ').replace(ID, ' ');

/** --excel=... wins over TEST_CASES_FILE in .env. */
export function excelFile(override?: string): string {
  const file = (override ?? process.env.TEST_CASES_FILE ?? '').trim().replace(/^["']|["']$/g, '');
  if (!file) throw new Error('No Excel file configured. Set TEST_CASES_FILE in .env or pass --excel="C:\\path\\file.xlsx"');
  if (/^https?:/i.test(file))
    throw new Error(
      'The Excel path is a web link. SharePoint links need a Microsoft login, so the agents cannot read them.\n' +
        'Download the file, or sync it with OneDrive ("Add shortcut to My files"), and use that local path instead.',
    );
  return path.resolve(file);
}

export async function findScenarios(ids: string[], file: string): Promise<Scenario[]> {
  const all = new Map((await loadScenarios(file)).map((s) => [s.id.toUpperCase(), s]));
  const missing = ids.filter((id) => !all.has(id));
  if (missing.length) throw new Error(`Test case(s) not found in ${path.basename(file)}: ${missing.join(', ')}`);
  return ids.map((id) => all.get(id)!);
}

/** Specs that automate a test case: the generated file, or any spec that mentions the ID. */
export function findSpecs(id: string, root = process.cwd()): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.spec.ts')) {
        const rel = path.relative(root, p).replace(/\\/g, '/');
        if (rel === specPathFor(id) || new RegExp(`\\b${id}\\b`, 'i').test(fs.readFileSync(p, 'utf8'))) out.push(rel);
      }
    }
  };
  if (fs.existsSync(path.join(root, 'tests'))) walk(path.join(root, 'tests'));
  return out;
}

/** Login accounts named in the first step, in order ("Log in as Employee (repeat as Manager)" => EMPLOYEE, MANAGER). */
export function rolesOf(s: Scenario): string[] {
  const first = (s.steps[0]?.action ?? '').replace(/\(not [^)]*\)/gi, '').replace(/\bnon-(super[ -]?admin|\w+)/gi, '');
  if (/^(log ?in\b|as\b)/i.test(first)) {
    const roles = [...first.matchAll(/\b(super ?admin|admin|manager|employee|leadership|lead)\b/gi)].map((m) => {
      const r = m[1].toUpperCase().replace(/ /g, '');
      return r === 'SUPERADMIN' ? 'USER' : r;
    });
    if (roles.length) return [...new Set(roles)];
  }
  // Sign-in scenarios start logged out
  return /login attempt|attempt login|login pages?|sign[ -]?in page/i.test(s.steps.map((x) => x.action).join(' ')) ? ['NONE'] : [];
}

/** The step that says which page to open, so other words in the test case do not pick the wrong menu. */
export const navigationStep = (s: Scenario) => s.steps.find((x) => /\b(navigate to|go to|open)\b/i.test(x.action))?.action;


export function toPlanMarkdown(s: Scenario): string {
  const lines: string[] = [];
  lines.push(`# ${s.id}: ${s.title}`, '', '## Test Scenarios', '', `### 1. ${s.module ?? 'Scenarios'}`, '', '**Seed:** `tests/seed.spec.ts`', '');
  lines.push(`#### 1.1. ${s.title}`, '', `**File:** \`${specPathFor(s.id)}\``, '');
  if (s.priority) lines.push(`**Priority:** ${s.priority}`, '');
  if (s.testData) lines.push(`**Test data:** ${s.testData}`, '');
  lines.push('**Steps:**');
  if (s.precondition) lines.push(`  1. Precondition: ${s.precondition}`);
  const offset = s.precondition ? 1 : 0;
  s.steps.forEach((st, i) => {
    lines.push(`  ${i + 1 + offset}. ${st.action}`);
    if (st.expected) lines.push(`    - expect: ${st.expected}`);
  });
  if (s.expected) lines.push(`    - expect: ${s.expected}`);
  lines.push('');
  return lines.join('\n');
}

export function writePlan(s: Scenario, root = process.cwd()): string {
  const dir = path.join(root, 'specs');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${slug(s.id)}.md`);
  fs.writeFileSync(file, toPlanMarkdown(s));
  return path.relative(root, file).replace(/\\/g, '/');
}