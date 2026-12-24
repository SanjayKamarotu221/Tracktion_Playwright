// Pasted user stories (Jira or plain text): recognise them, split several into single ones, find their roles. No AI.
import fs from 'fs';
import path from 'path';

export interface Story { id: string; title: string; text: string; roles: string[]; specPath: string }

const KEY = String.raw`(?!(?:TC|UTF|ISO|SHA|WCAG|TKT)-)[A-Z][A-Z0-9]{1,9}-\d+`; // Jira key, e.g. TRAC-1234
const LINK = /https?:\/\/\S+/gi;
const AS_A = /\bas (?:an?|the) [^\n,]{2,60}?,?\s+I(?:\s+(?:want|need|can|should|must|would like|am able)\b|'d like\b)/i;

/** Text that describes wanted behaviour, not only a reference to it. */
export const isStory = (text: string) =>
  AS_A.test(text) || /\bacceptance criteria\b/i.test(text) || /\bAC\s*\d*\s*:/.test(text) || (/\bgiven\b/i.test(text) && /\bwhen\b/i.test(text) && /\bthen\b/i.test(text));

export const jiraKeys = (text: string) => [...new Set(text.match(new RegExp(String.raw`\b${KEY}\b`, 'g')) ?? [])];

const FILLER = /\b(hi|hello|hey|manager|can|could|would|you|please|now|write|create|generate|automate|build|make|prepare|read|open|check|run|execute|it|and|then|let|me|know|the|a|an|for|from|of|on|in|to|this|these|that|with|my|our|jira|user|story|stories|issue|issues|ticket|tickets|test|tests|script|scripts|spec|specs|case|cases|automation|playwright|once|done|its|it's|here|is|are|link|url|key|id)\b/gi;
/** Only a Jira key or link, without the story: there is nothing to automate from. */
export function onlyReference(text: string): boolean {
  if (isStory(text) || !(jiraKeys(text).length || /https?:\/\/\S*(atlassian\.net|\/browse\/)/i.test(text))) return false;
  const rest = text.replace(LINK, ' ').replace(new RegExp(String.raw`\b${KEY}\b`, 'g'), ' ').replace(FILLER, ' ');
  return (rest.match(/[a-z]{2,}/gi) ?? []).length < 4;
}

/** Accounts named in free text, the one after "As a ..." first. */
export function rolesIn(text: string): string[] {
  const clean = text.replace(/\bnon-(super[ -]?admin|\w+)/gi, ' ');
  const found: string[] = [];
  const add = (word: string) => {
    let r = word.toUpperCase().replace(/[^A-Z]/g, '').replace(/S$/, '');
    if (r === 'SUPERADMIN') r = 'USER';
    if (r === 'LEADERSHIP' && !(process.env.LEADERSHIP_EMAIL && process.env.LEADERSHIP_PASSWORD)) r = 'ADMIN'; // same fallback as users.ts
    if (!found.includes(r)) found.push(r);
  };
  const ROLE = String.raw`super[ -]?admin|admin|manager|employee|leadership|lead`;
  for (const m of clean.matchAll(new RegExp(String.raw`\bas (?:an? |the )?(${ROLE})\b`, 'gi'))) add(m[1]);
  // "lead" is also a verb: outside "as a lead" only the capitalised word counts
  for (const m of clean.matchAll(/\b(super[ -]?admins?|admins?|managers?|employees?|leadership)\b|\b(Leads?)\b(?! to\b)/gi)) {
    if (m[2] && !/^L/.test(m[2])) continue;
    add(m[1] ?? m[2]);
  }
  return found;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 45).replace(/-+$/, '');

function titleOf(text: string): string {
  const want = text.match(/\bI\s+(?:want|need|would like)\s+(?:to\s+)?([^\n]+?)(?:\s+so that\b|[.\n]|$)/i)?.[1];
  const first = text.split('\n').map((l) => l.replace(LINK, '').replace(new RegExp(String.raw`^\W*${KEY}\b`), '').replace(/^\W*((user |jira )?story\s*#?\d*|title|summary)\s*[:.)-]*/i, '').replace(/^[\s#*\[\]:.)-]+/, '').trim()).find(Boolean) ?? '';
  return (!first || AS_A.test(first) || /^acceptance criteria/i.test(first) ? want ?? first : first).slice(0, 120) || 'story';
}

/** Instruction before the story ("Create a script for this story:") and every single story. No stories = a normal prompt. */
export function parseStories(prompt: string): { instruction: string; stories: Story[] } {
  const text = prompt.replace(/\r\n/g, '\n').trim();
  if (!isStory(text)) return { instruction: text, stories: [] };
  const rows = text.split('\n');
  const keyed = new RegExp(String.raw`^\W*(?:\d+[.)]\s*)?(?:https?://\S*/browse/)?${KEY}\b`);
  const numbered = /^\W*(?:user |jira )?story\s*#?\s*\d+\b/i;
  const cut = (starts: number[]) => {
    const at = [...new Set([0, ...starts])].sort((a, b) => a - b);
    const out: string[] = [];
    let head = '';
    at.forEach((s, i) => {
      const part = rows.slice(s, at[i + 1]).filter((l) => !/^\s*([-=*_])\1{2,}\s*$/.test(l)).join('\n').trim();
      if (!part) return;
      if (isStory(part)) out.push(part);
      else if (out.length) out[out.length - 1] += `\n${part}`; // e.g. linked issues below a story
      else head += `${part}\n`;
    });
    return { out, head: head.trim() };
  };
  const marks = rows.flatMap((l, i) => (keyed.test(l) || numbered.test(l) || /^\s*([-=*_])\1{2,}\s*$/.test(l) ? [i] : []));
  let { out, head } = cut(marks);
  if (out.length < 2 && !marks.length) {
    // No keys or separators: every paragraph that starts with "As a ... I want" (or a title line above it) is a story
    const starts = rows.flatMap((l, i) => {
      if (!/^\W*as (an?|the)\b/i.test(l) || !AS_A.test(rows.slice(i, i + 2).join(' '))) return [];
      if (i === 0 || !rows[i - 1].trim()) return [i];
      return i === 1 || !rows[i - 2].trim() ? [i - 1] : [];
    });
    if (starts.length > 1) ({ out, head } = cut(starts));
  }
  // Instruction on the same line as the story: "Create tests for this story: As a ..."
  let instruction = head;
  if (!instruction) {
    const m = out[0].match(new RegExp(String.raw`^([^\n]*?\b(?:tests?|scripts?|specs?|story|stories|${KEY})\s*[:.-]?)\s*(?:\n|(?=as an? ))`, 'i'));
    if (m && !keyed.test(m[1]) && !numbered.test(m[1])) instruction = m[1].trim();
  }
  const used = new Map<string, number>();
  const stories = out.map((part): Story => {
    const body = part.startsWith(instruction) && instruction ? part.slice(instruction.length).trim() : part;
    const top = body.split('\n').slice(0, 2).join('\n');
    const key = top.match(new RegExp(String.raw`^\W*(?:\d+[.)]\s*)?(?:https?://\S*/browse/)?(${KEY})\b`))?.[1] ?? (out.length === 1 ? jiraKeys(instruction)[0] : undefined);
    const title = titleOf(body);
    let id = key ?? `STORY-${slug(title)}`;
    const n = (used.get(id) ?? 0) + 1;
    used.set(id, n);
    if (n > 1) id += `-${n}`;
    return { id, title, text: body, roles: rolesIn(body), specPath: `tests/stories/${id}.spec.ts` };
  });
  return { instruction, stories };
}

/** Keeps the story next to the Excel cases in specs/. A changed story is only a problem (`changed`) when a script was already written from the old text. */
export function saveStory(s: Story, root = process.cwd()): { file: string; changed: boolean } {
  const rel = `specs/${s.id}.md`;
  const file = path.join(root, rel);
  const body = `# ${s.id}: ${s.title}\n\n**File:** \`${s.specPath}\`\n\n${s.text}\n`;
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : undefined;
  const scripted = fs.existsSync(path.join(root, s.specPath));
  if (old === undefined || !scripted) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  }
  return { file: rel, changed: scripted && old !== undefined && old !== body };
}
