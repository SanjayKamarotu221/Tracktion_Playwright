// One-time setup: EXISTING project ki agents add chesthundi. Edi overwrite cheyadu, missing vi matrame add chesthundi.
//   node agents/setup.js
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = process.cwd();
const pkgPath = path.join(root, 'package.json');
if (!fs.existsSync(pkgPath)) {
  console.error('package.json ikkada ledu. Project root lo (package.json unna folder lo) run cheyyi.');
  process.exit(1);
}

const raw = fs.readFileSync(pkgPath, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const indent = (raw.match(/^([ \t]+)"/m) || [, '  '])[1];
const pkg = JSON.parse(raw);

// 1) npm script
pkg.scripts = pkg.scripts || {};
if (pkg.scripts.agent) {
  console.log('- package.json: "agent" script already undi (marchaledu)');
} else {
  pkg.scripts.agent = 'tsx agents/manager.ts';
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, indent).replace(/\n/g, eol) + eol);
  console.log('- package.json: "agent" script add chesanu');
}

// 2) tsx (TypeScript scripts run cheyadaniki)
const hasTsx = (pkg.devDependencies && pkg.devDependencies.tsx) || (pkg.dependencies && pkg.dependencies.tsx);
if (hasTsx) {
  console.log('- tsx already installed');
} else if (process.env.AGENT_SETUP_SKIP_INSTALL) {
  console.log('- tsx install skip chesanu (AGENT_SETUP_SKIP_INSTALL)');
} else {
  console.log('- npm install -D tsx ...');
  const r = spawnSync('npm', ['install', '-D', 'tsx'], { cwd: root, shell: true, stdio: 'inherit' });
  if (r.status !== 0) console.log('  tsx install fail ayindi. Manual ga run cheyyi: npm install -D tsx');
}

// 3) .env.example + .env lo missing keys (values blank, nuvve fill cheyyali)
const KEYS = [
  ['OPENROUTER_API_KEY', ''],
  ['AGENT_MODEL_FAST', ''],
  ['AGENT_MODEL_CODE', ''],
  ['AGENT_MAX_CALLS', '10'],
  ['AGENT_MAX_TOKENS', '80000'],
  ['AGENT_MAX_COST_USD', '0.25'],
  ['TEST_CASES_FILE', ''],
];
for (const name of ['.env.example', '.env']) {
  const p = path.join(root, name);
  if (!fs.existsSync(p)) {
    console.log(`- ${name} ledu, skip`);
    continue;
  }
  const text = fs.readFileSync(p, 'utf8');
  const e = text.includes('\r\n') ? '\r\n' : '\n';
  const missing = KEYS.filter(([k]) => !new RegExp(`^\\s*${k}\\s*=`, 'm').test(text));
  if (!missing.length) {
    console.log(`- ${name}: agent keys already unnayi`);
    continue;
  }
  const add = (text.endsWith('\n') || !text.length ? '' : e) + e + '# --- agents (OpenRouter) ---' + e + missing.map(([k, v]) => `${k}=${v}`).join(e) + e;
  fs.appendFileSync(p, add);
  console.log(`- ${name}: ${missing.map(([k]) => k).join(', ')} add chesanu`);
}

console.log('\nAipoyindi. Ippudu .env lo OPENROUTER_API_KEY, AGENT_MODEL_FAST, AGENT_MODEL_CODE fill cheyyi.');
console.log('Try: npm run agent -- --digest');
