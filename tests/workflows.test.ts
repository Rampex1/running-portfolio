// M6 GitHub Actions workflows: plain-text checks on .github/workflows (no YAML parser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../.github/workflows/', import.meta.url));
function wf(name: string): string {
  const f = path.join(dir, name);
  assert.ok(existsSync(f), `.github/workflows/${name} is missing`);
  return readFileSync(f, 'utf8');
}
const all = () => readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
const has = (text: string, needle: string, name: string) => assert.ok(text.includes(needle), `${name} lacks ${needle}`);
const noSecrets = (text: string, name: string) => assert.ok(!text.includes('secrets.'), `${name} references secrets`);

// The job blocks under `jobs:` (two-space indented keys), by job id.
function jobs(text: string): Record<string, string> {
  const body = text.slice(text.search(/^jobs:\s*$/m));
  const out: Record<string, string> = {};
  const parts = body.split(/^ {2}([A-Za-z0-9_-]+):\s*$/m);
  for (let i = 1; i < parts.length; i += 2) out[parts[i]!] = parts[i + 1]!;
  return out;
}

// ---------- _deploy.yml ----------

test('_deploy.yml is a reusable workflow (workflow_call)', () => {
  assert.match(wf('_deploy.yml'), /^on:\s*\n\s+workflow_call\b|^on:\s*\[?\s*workflow_call\b/m);
});

test('_deploy.yml references no secrets', () => {
  noSecrets(wf('_deploy.yml'), '_deploy.yml');
});

test('_deploy.yml checks out main without persisted credentials', () => {
  const t = wf('_deploy.yml');
  has(t, 'ref: main', '_deploy.yml');
  has(t, 'persist-credentials: false', '_deploy.yml');
});

test('_deploy.yml serialises deploys in the pages group without cancelling', () => {
  const t = wf('_deploy.yml');
  has(t, 'group: pages', '_deploy.yml');
  has(t, 'cancel-in-progress: false', '_deploy.yml');
});

test('_deploy.yml grants pages: write and id-token: write', () => {
  const t = wf('_deploy.yml');
  has(t, 'pages: write', '_deploy.yml');
  has(t, 'id-token: write', '_deploy.yml');
});

test('_deploy.yml uploads a pages artifact and deploys it', () => {
  const t = wf('_deploy.yml');
  assert.match(t, /uses:\s*actions\/upload-pages-artifact@/);
  assert.match(t, /uses:\s*actions\/deploy-pages@/);
});

// ---------- deploy.yml ----------

test('deploy.yml triggers on push to main', () => {
  assert.match(wf('deploy.yml'), /^\s+push:\s*\n\s+branches:\s*(?:\[\s*['"]?main['"]?\s*\]|\n\s+-\s*['"]?main['"]?\s*$)/m);
});

test('deploy.yml can be run by hand (workflow_dispatch)', () => {
  has(wf('deploy.yml'), 'workflow_dispatch', 'deploy.yml');
});

test('deploy.yml calls the reusable _deploy.yml', () => {
  assert.match(wf('deploy.yml'), /uses:\s*['"]?\.\/\.github\/workflows\/_deploy\.yml/);
});

test('deploy.yml references no secrets', () => {
  noSecrets(wf('deploy.yml'), 'deploy.yml');
});

// ---------- sync.yml ----------

test('sync.yml runs hourly at :17 and daily at 06:17', () => {
  const t = wf('sync.yml');
  assert.match(t, /cron:\s*['"]17 \* \* \* \*['"]/);
  assert.match(t, /cron:\s*['"]17 6 \* \* \*['"]/);
});

test('sync.yml maps a job output changed from a step output', () => {
  has(wf('sync.yml'), 'changed: ${{ steps.', 'sync.yml');
});

test('sync.yml deploys through _deploy.yml only when not cancelled and data changed or on the daily run', () => {
  const found = Object.entries(jobs(wf('sync.yml'))).filter(([, body]) => /uses:\s*['"]?\.\/\.github\/workflows\/_deploy\.yml/.test(body));
  assert.equal(found.length, 1, 'no single job in sync.yml uses ./.github/workflows/_deploy.yml');
  const [id, body] = found[0]!;
  assert.match(body, /^\s+if:/m, `job ${id} has no if:`);
  for (const needle of ['!cancelled()', "needs.sync.outputs.changed == 'true'", "github.event.schedule == '17 6 * * *'"]) has(body, needle, `job ${id}`);
});

// ---------- plan.yml (2026-12-08): /plan/ starts it with the coach's text ----------

test('plan.yml runs only by hand (workflow_dispatch), with a run-name that carries the id /plan/ looks for', () => {
  const t = wf('plan.yml');
  assert.match(t, /^on:\s*\n\s+workflow_dispatch:/m);
  assert.doesNotMatch(t, /^\s+(push|pull_request|schedule|workflow_run|pull_request_target):/m);
  has(t, 'run-name: plan ${{ inputs.action }} ${{ inputs.id }}', 'plan.yml');
});

test('plan.yml uses no secret but ANTHROPIC_API_KEY, and never interpolates an input into a run: line', () => {
  const t = wf('plan.yml');
  assert.deepEqual([...new Set(t.match(/secrets\.[A-Z_]+/g))], ['secrets.ANTHROPIC_API_KEY']);
  for (const line of t.split('\n').filter((l) => /^\s+(- )?run:/.test(l))) assert.doesNotMatch(line, /\$\{\{/, line.trim());
});

test('plan.yml checks out without persisted credentials and deploys through _deploy.yml only when data changed', () => {
  const t = wf('plan.yml');
  has(t, 'persist-credentials: false', 'plan.yml');
  const { deploy } = jobs(t);
  assert.ok(deploy, 'plan.yml has no deploy job');
  assert.match(deploy, /uses:\s*\.\/\.github\/workflows\/_deploy\.yml/);
  has(deploy, "if: ${{ needs.plan.outputs.changed == 'true' }}", 'the deploy job');
  assert.match(t, /^permissions:\s*\n\s+contents: write\s*$/m);
});

// ---------- ci.yml ----------

test('ci.yml triggers on pull_request', () => {
  has(wf('ci.yml'), 'pull_request', 'ci.yml');
});

test('ci.yml references no secrets', () => {
  noSecrets(wf('ci.yml'), 'ci.yml');
});

test('ci.yml runs npm test and npm run build', () => {
  const t = wf('ci.yml');
  has(t, 'npm test', 'ci.yml');
  has(t, 'npm run build', 'ci.yml');
});

// ---------- every workflow ----------

test('every remote action is pinned to a 40-hex-character commit SHA', () => {
  for (const name of all()) {
    for (const m of wf(name).matchAll(/uses:\s*['"]?([^\s'"#]+)/g)) {
      const ref = m[1]!;
      if (ref.startsWith('./')) continue;
      assert.match(ref, /^[^@/]+\/[^@]+@[0-9a-f]{40}$/, `${name}: ${ref} is not pinned to a SHA`);
    }
  }
});

test('every node-version is 24', () => {
  let seen = 0;
  for (const name of all()) {
    for (const m of wf(name).matchAll(/node-version:\s*['"]?([^\s'"#]+)/g)) {
      seen++;
      assert.equal(m[1], '24', `${name}: node-version ${m[1]}`);
    }
  }
  assert.ok(seen > 0, 'no workflow sets node-version');
});

// ---- Review fixes (M6) ----
{
  const wf = (name: string) => readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8');
  const deployJob = (text: string) => text.slice(text.search(/^\s{2}deploy:\s*$/m));

  test('no caller passes secrets to the deploy job, and each grants pages/id-token write', () => {
    for (const name of ['sync.yml', 'deploy.yml']) {
      const body = deployJob(wf(name));
      assert.ok(!/secrets:/.test(body), `${name} deploy job passes secrets`);
      assert.match(body, /pages: write/, name);
      assert.match(body, /id-token: write/, name);
    }
  });

  test('builds run with Astro telemetry disabled', () => {
    for (const name of ['_deploy.yml', 'ci.yml']) assert.match(wf(name), /ASTRO_TELEMETRY_DISABLED: 1/, name);
  });
}
