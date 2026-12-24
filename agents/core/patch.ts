// Safe file changes for ALL agents: allow-list, exact-unique "old" text, assertion guard and full rollback.
import fs from 'fs';
import path from 'path';

export interface Patch { file: string; old: string; new: string }
export type Allow = (rel: string) => boolean;
export interface Result { ok: boolean; why?: string }

export const eolOf = (s: string) => (s.includes('\r\n') ? '\r\n' : '\n');

/** Root nundi relative path ('/' tho), root bayataki velthe null. */
export function toRel(root: string, file: string): string | null {
  if (!file) return null;
  const abs = path.resolve(root, file);
  const rel = path.relative(root, abs).replace(/\\/g, '/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel;
}

// LLM sometimes copies the "12| " line-number prefix from numbered code: strip it when EVERY line has it
function stripLineNumbers(s: string): string {
  const lines = s.split(/\r?\n/);
  return lines.every((l) => /^\s*\d+\| ?/.test(l) || !l.trim()) ? lines.map((l) => l.replace(/^\s*\d+\| ?/, '')).join('\n') : s;
}

// expect(...).toX(args) matchers: healer / explorer ivi marchakudadu
const MATCHER = /\.((?:not\.)?to[A-Z]\w*)\(([^)]*)\)/g;
export function assertionsOf(text: string): string {
  return [...text.matchAll(MATCHER)].map((m) => `${m[1]}(${m[2].replace(/\s+/g, ' ').trim()})`).sort().join('|');
}

/** Groups file edits so they can all be undone together (snapshot before first write). */
export class Transaction {
  private originals = new Map<string, string | null>(); // null = file was created by us

  constructor(private readonly root: string) {}

  get files(): string[] {
    return [...this.originals.keys()];
  }

  private remember(rel: string) {
    if (this.originals.has(rel)) return;
    const abs = path.join(this.root, rel);
    this.originals.set(rel, fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null);
  }

  patch(p: Patch, allow: Allow, opts: { protectAssertions?: boolean } = {}): Result {
    const rel = toRel(this.root, p.file);
    if (!rel || !allow(rel)) return { ok: false, why: `not allowed to edit ${p.file}` };
    const abs = path.join(this.root, rel);
    if (!fs.existsSync(abs)) return { ok: false, why: `file not found: ${p.file}` };
    const text = fs.readFileSync(abs, 'utf8');
    const eol = eolOf(text);
    const oldS = stripLineNumbers(p.old ?? '').replace(/\r?\n/g, eol);
    const newS = stripLineNumbers(p.new ?? '').replace(/\r?\n/g, eol);
    if (!oldS.trim()) return { ok: false, why: 'empty "old"' };
    const count = text.split(oldS).length - 1;
    if (count !== 1) return { ok: false, why: `"old" text found ${count} times in ${rel} (must be exactly 1)` };
    const next = text.replace(oldS, () => newS);
    // Whole-file compare: "old" fragment lo "." lekapoyina (toHaveText('x') ani matrame) catch avuthundi.
    // Assertions ADD cheyyadam ok (explorer kotha verify methods), unna vaati marchadam / teeseyyadam kaadu.
    if (opts.protectAssertions) {
      const before = assertionsOf(text).split('|').filter(Boolean);
      const after = assertionsOf(next).split('|').filter(Boolean);
      const missing = before.filter((a) => {
        const i = after.indexOf(a);
        if (i < 0) return true;
        after.splice(i, 1);
        return false;
      });
      if (missing.length) return { ok: false, why: `patch changes/removes an assertion in ${rel}: ${missing[0]} (not allowed)` };
    }
    if ((next.match(/waitForTimeout\s*\(/g) ?? []).length > (text.match(/waitForTimeout\s*\(/g) ?? []).length)
      return { ok: false, why: `patch adds waitForTimeout in ${rel} (framework rule)` };
    this.remember(rel);
    fs.writeFileSync(abs, next);
    return { ok: true };
  }

  create(file: string, content: string, allow: Allow): Result {
    const rel = toRel(this.root, file);
    if (!rel || !allow(rel)) return { ok: false, why: `not allowed to create ${file}` };
    const abs = path.join(this.root, rel);
    if (fs.existsSync(abs)) return { ok: false, why: `${rel} already exists (never overwritten)` };
    this.remember(rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content.endsWith('\n') ? content : content + '\n');
    return { ok: true };
  }

  rollback() {
    for (const [rel, text] of this.originals) {
      const abs = path.join(this.root, rel);
      if (text === null) fs.rmSync(abs, { force: true });
      else fs.writeFileSync(abs, text);
    }
    this.originals.clear();
  }
}

/** Numbered code excerpt (for LLM) around given 1-based line ranges. */
export function numberedExcerpt(text: string, ranges: [number, number][], label: string): string {
  const lines = text.split(/\r?\n/);
  const sorted = ranges
    .map(([a, b]) => [Math.max(1, a), Math.min(lines.length, b)] as [number, number])
    .sort((x, y) => x[0] - y[0]);
  const merged: [number, number][] = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  return merged
    .map(([a, b]) => `--- ${label} lines ${a}-${b} ---\n` + lines.slice(a - 1, b).map((l, i) => `${a + i}| ${l}`).join('\n'))
    .join('\n');
}
