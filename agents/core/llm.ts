

import fs from 'fs';
import path from 'path';

export class BudgetExceeded extends Error {}

const num = (v: string | undefined, d: number) =>
  v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d;


const limits = () => ({
  maxCalls: num(process.env.AGENT_MAX_CALLS, 10),
  maxTokens: num(process.env.AGENT_MAX_TOKENS, 80_000),
  maxCostUsd: num(process.env.AGENT_MAX_COST_USD, 0.25),
});

export const usage = { calls: 0, tokens: 0, costUsd: 0, lightCalls: 0 };

export const estimateTokens = (text: string) => Math.ceil(text.length / 3); // code and YAML: about 3 characters per token

// ---- Secrets redaction ----

const SENSITIVE_NAME = /EMAIL|PASSWORD|PASSWD|PASS\b|SECRET|TOKEN|API_?KEY|_KEY\b|BASE_URL|USER(NAME|PROFILE)?\b|HOME/i;
const BORING_VALUE = /^(true|false|on|off|yes|no|null|undefined|\d+(\.\d+)?)$/i;
/** A one-word value that the page objects / tests already use as normal text (e.g. the product name). Replacing it
 *  would corrupt every snapshot, and the <KEY> label would even tell the reader what the value is. */
function isPlainAppWord(value: string): boolean {
  if (!/^[A-Za-z]+$/.test(value)) return false;
  return ['pages', 'tests'].some((dir) => fs.existsSync(dir) && (fs.readdirSync(dir, { recursive: true }) as string[])
    .some((f) => f.endsWith('.ts') && new RegExp(`\\b${value}\\b`).test(fs.readFileSync(path.join(dir, f), 'utf8'))));
}

let secretCache: { key: string; value: string }[] | null = null;

function secrets(): { key: string; value: string }[] {
  if (secretCache) return secretCache;
  const list: { key: string; value: string }[] = [];
  for (const [key, value] of Object.entries(process.env)) {
    if (!value || value.length < 4 || BORING_VALUE.test(value) || !SENSITIVE_NAME.test(key) || isPlainAppWord(value)) continue;
    list.push({ key, value });
    // Paths may appear with the other slash style in stack traces
    if (/[\\/]/.test(value)) list.push({ key, value: value.replace(/\\/g, '/') });
  }
  secretCache = list.sort((a, b) => b.value.length - a.value.length);
  return secretCache;
}

export function redact(text: string): string {
  let out = text;
  for (const { key, value } of secrets()) out = out.split(value).join(`<${key}>`);
  return out;
}

/** True when the text contains the value of a sensitive env var (e.g. a hardcoded password). */
export function containsSecret(text: string): boolean {
  return redact(text) !== text;
}

export interface AskOptions {
  model: string;
  system: string;
  user: string;
  maxTokens?: number; // output cap (cost control)
  temperature?: number;
  light?: boolean; // many small calls to the cheap model: limited by cost and by their own count, not logged one by one
}

// Dearest call so far per kind (model + reply size). A new kind is assumed to cost half the dearest of its model.
const dearest = new Map<string, number>();
function expectedCost(model: string, maxOut: number): number {
  const same = dearest.get(`${model}|${maxOut}`);
  if (same !== undefined) return same;
  return Math.max(0, ...[...dearest].filter(([k]) => k.startsWith(`${model}|`)).map(([, v]) => v)) / 2;
}

function guard(estimatedInput: number, maxOut: number, model: string, light = false) {
  const l = limits();
  const next = expectedCost(model, maxOut);
  if (usage.costUsd + next > l.maxCostUsd)
    throw new BudgetExceeded(`Cost limit reached: $${usage.costUsd.toFixed(3)} used and another call costs about $${next.toFixed(3)} (limit $${l.maxCostUsd}). Raise AGENT_MAX_COST_USD if needed.`);
  if (light) {
    if (usage.lightCalls >= 60) throw new BudgetExceeded('Walkthrough limit reached (60 small calls).');
    return;
  }
  if (usage.calls + 1 > l.maxCalls)
    throw new BudgetExceeded(`Call limit reached (${l.maxCalls}). Raise AGENT_MAX_CALLS if needed.`);
  if (usage.tokens + estimatedInput + maxOut > l.maxTokens)
    throw new BudgetExceeded(`Token limit would be exceeded (${l.maxTokens}). Raise AGENT_MAX_TOKENS if needed.`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));


export function assertLlmConfig(which: 'code' | 'fast' = 'code'): void {
  const key = process.env.OPENROUTER_API_KEY ?? '';
  const modelVar = which === 'code' ? 'AGENT_MODEL_CODE' : 'AGENT_MODEL_FAST';
  const model = process.env[modelVar] ?? '';
  const problems: string[] = [];
  if (!key) problems.push('OPENROUTER_API_KEY is empty');
  else if (key.length < 20 || /your|xxx|changeme|placeholder|<|>/i.test(key))
    problems.push('OPENROUTER_API_KEY looks like a placeholder (real keys start with "sk-or-v1-", get one at https://openrouter.ai/keys)');
  if (!model) problems.push(`${modelVar} is empty`);
  else if (!/^[\w.-]+\/[\w.:-]+$/.test(model))
    problems.push(`${modelVar}="${model.length > 40 ? model.slice(0, 40) + '...' : model}" is not an OpenRouter model id like "provider/model" (see https://openrouter.ai/models)`);
  if (problems.length) throw new Error(`LLM is not configured in .env:\n  - ${problems.join('\n  - ')}`);
}

export async function ask(opts: AskOptions): Promise<string> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY is missing. Add it to .env');
  if (!opts.model) throw new Error('Model name is empty. Set AGENT_MODEL_FAST / AGENT_MODEL_CODE in .env');

  const system = redact(opts.system);
  const user = redact(opts.user);
  const maxOut = opts.maxTokens ?? 1500;
  guard(estimateTokens(system + user), maxOut, opts.model, opts.light);

  const base = process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1';
  const body = JSON.stringify({
    model: opts.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: maxOut,
    temperature: opts.temperature ?? 0.1,
    // Thinking is billed as output and counts against max_tokens; at the default level it can eat the whole reply
    reasoning: { effort: process.env.AGENT_REASONING || 'low' },
    usage: { include: true }, 
  });

  let lastError = '';
  for (let attempt = 0; attempt <= 2; attempt++) {
    if (attempt) await sleep(num(process.env.AGENT_RETRY_DELAY_MS, 1500) * attempt);
    let res: Response;
    try {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'X-OpenRouter-Title': 'Playwright agents',
        },
        body,
        signal: AbortSignal.timeout(num(process.env.AGENT_HTTP_TIMEOUT_MS, 120_000)),
      });
    } catch (e: any) {
      // network error / timeout: retry
      lastError = e?.name === 'TimeoutError' ? 'request timed out' : `network error: ${e?.message ?? e}`;
      continue;
    }

    if (res.status === 429 || res.status >= 500) {
      lastError = `HTTP ${res.status}`;
      continue;
    }
    if (!res.ok) throw new Error(`OpenRouter error ${res.status}: ${(await res.text()).slice(0, 300)}`);

    const data: any = await res.json();
    const text: string = data.choices?.[0]?.message?.content ?? '';
    const inTok = data.usage?.prompt_tokens ?? estimateTokens(system + user);
    const outTok = data.usage?.completion_tokens ?? estimateTokens(text);
    const cost = typeof data.usage?.cost === 'number' ? data.usage.cost : 0;

    if (opts.light) usage.lightCalls += 1;
    else {
      usage.calls += 1;
      usage.tokens += inTok + outTok;
    }
    usage.costUsd += cost;
    const kind = `${opts.model}|${maxOut}`;
    dearest.set(kind, Math.max(dearest.get(kind) ?? 0, cost));
    if (!opts.light) console.log(
      `[llm] ${opts.model} in=${inTok} out=${outTok} cost=$${cost.toFixed(5)} | total calls=${usage.calls} tokens=${usage.tokens} cost=$${usage.costUsd.toFixed(5)}`,
    );
    if (data.choices?.[0]?.finish_reason === 'length')
      throw new Error(`The AI reply was cut off at ${maxOut} tokens and cannot be used. Stopped: asking the same again would cost the same again.`);
    return text;
  }
  throw new Error(`OpenRouter failed after retries (${lastError})`);
}


export function parseJson<T = any>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error(`No JSON found in model reply: ${text.slice(0, 200)}`);
  return JSON.parse(cleaned.slice(start, end + 1));
}
