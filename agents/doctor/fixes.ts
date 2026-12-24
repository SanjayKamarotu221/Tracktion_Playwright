
import fs from 'fs';
import path from 'path';
import { Issue, listSourceFiles, SCAN_DIRS, ROOT_FILES } from './checks';
import { Allow, eolOf, Patch, Transaction } from '../core/patch';

export type { Patch };

const read = (root: string, f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const write = (root: string, f: string, s: string) => fs.writeFileSync(path.join(root, f), s);


export function fixStrayMarkers(root: string, issues: Issue[]): string[] {
  const done: string[] = [];
  const byFile = new Map<string, number[]>();
  for (const i of issues.filter((x) => x.kind === 'conflict' && x.stray)) {
    byFile.set(i.file, [...(byFile.get(i.file) ?? []), i.line - 1]);
  }
  for (const [file, idx] of byFile) {
    const eol = eolOf(read(root, file));
    const lines = read(root, file).split(/\r?\n/);
    [...new Set(idx)].sort((a, b) => b - a).forEach((i) => lines.splice(i, 1));
    write(root, file, lines.join(eol));
    done.push(`${file}: ${idx.length} stray conflict marker line(s) removed`);
  }
  return done;
}


export function fixDidYouMean(root: string, issues: Issue[]): string[] {
  const done: string[] = [];
  const todo = issues.filter((i) => i.kind === 'ts' && /^TS(2551|2552|2724)$/.test(i.code ?? ''))
    .sort((a, b) => b.line - a.line || b.col - a.col);
  for (const i of todo) {
    const bad = i.message.match(/'(\w+)'/)?.[1];
    const good = i.message.match(/Did you mean '(\w+)'/)?.[1];
    if (!bad || !good) continue;
    const eol = eolOf(read(root, i.file));
    const lines = read(root, i.file).split(/\r?\n/);
    const line = lines[i.line - 1] ?? '';
    if (line.slice(i.col - 1, i.col - 1 + bad.length) !== bad) continue;
    lines[i.line - 1] = line.slice(0, i.col - 1) + good + line.slice(i.col - 1 + bad.length);
    write(root, i.file, lines.join(eol));
    done.push(`${i.file}:${i.line}: ${bad} -> ${good}`);
  }
  return done;
}

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}


export function fixRelativeImports(root: string, issues: Issue[]): string[] {
  const done: string[] = [];
  const files = listSourceFiles(root).map((f) => f.replace(/\.ts$/, ''));
  for (const i of issues.filter((x) => x.kind === 'ts' && x.code === 'TS2307')) {
    const spec = i.message.match(/module '(\.[^']*)'/)?.[1];
    if (!spec) continue;
    const wanted = path.posix.normalize(path.posix.join(path.posix.dirname(i.file), spec));
    const ranked = files.map((f) => ({ f, d: lev(f.toLowerCase(), wanted.toLowerCase()) })).sort((a, b) => a.d - b.d);
    if (!ranked.length || ranked[0].d > 3 || (ranked[1] && ranked[1].d === ranked[0].d)) continue;
    let rel = path.posix.relative(path.posix.dirname(i.file), ranked[0].f);
    if (!rel.startsWith('.')) rel = './' + rel;
    const text = read(root, i.file);
    if (!text.includes(`'${spec}'`) && !text.includes(`"${spec}"`)) continue;
    write(root, i.file, text.replace(`'${spec}'`, `'${rel}'`).replace(`"${spec}"`, `"${rel}"`));
    done.push(`${i.file}: import '${spec}' -> '${rel}'`);
  }
  return done;
}


export function missingPackages(issues: Issue[]): string[] {
  return [...new Set(issues.filter((i) => i.kind === 'ts' && i.code === 'TS2307')
    .map((i) => i.message.match(/module '([^.'][^']*)'/)?.[1]).filter(Boolean) as string[])]
    .map((p) => (p.startsWith('@') ? p.split('/').slice(0, 2).join('/') : p.split('/')[0]));
}


const EDITABLE = new Set(SCAN_DIRS.filter((d) => d !== 'agents'));
export const doctorAllow: Allow = (rel) =>
  rel.endsWith('.ts') && (EDITABLE.has(rel.split('/')[0]) || ROOT_FILES.includes(rel));


export function applyPatch(root: string, p: Patch): { ok: boolean; why?: string } {
  return new Transaction(root).patch(p, doctorAllow);
}
