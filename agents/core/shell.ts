import { spawnSync } from 'child_process';

export interface RunOptions {
  timeoutMs?: number;
  env?: Record<string, string | undefined>;
}

// Command run chesi exit code + output istundi (Windows lo kuda npx work avuthundi)
export function run(cmd: string, cwd = process.cwd(), opts: RunOptions = {}) {
  const r = spawnSync(cmd, {
    cwd,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
    timeout: opts.timeoutMs,
    env: opts.env ? { ...process.env, ...opts.env } : process.env,
  });
  const timedOut = (r.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT';
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, timedOut };
}

// Shell ki velle arguments (file names, project names) safe ga unnaya: injection ki chance ledu
export const SAFE_ARG = /^[\w./\\:@-]+$/;
