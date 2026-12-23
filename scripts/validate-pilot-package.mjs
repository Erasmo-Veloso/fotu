import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const required = {
  'docs/pilot-readiness.md': ['Angola', 'consentimento', 'falsos positivos', 'stratum', 'NO-GO', 'biométric'],
  'docs/pilot-run-checklist.md': ['check-health.sh', 'check-metrics.mjs', 'restore', 'NO-GO'],
  'docs/pilot-incident-template.md': ['incidente', 'eliminação'],
  'docs/pilot-improvements-template.md': ['Prioridade', 'P0'],
  'ops/deploy.md': ['Secrets Manager', 'sha256', 'rollback', 'RESTORE_DATABASE_URL'],
  'ops/evidence/README.md': ['Git', 'biometric'],
  'Dockerfile': ['npm ci', 'NODE_BASE', '@sha256:'],
  'worker/Dockerfile': ['uv sync --locked', 'PYTHON_BASE', '@sha256:'],
  'scripts/verify-backup.sh': ['pg_dump', 'pg_restore'],
  'scripts/validate-restore-target.mjs': ['fotu_restore_check', 'localhost'],
  'scripts/test-backup-restore-safety.sh': ['YES_DROP_PUBLIC_SCHEMA', 'evil.example'],
  'scripts/check-health.sh': ['HEALTH_URL', 'curl'],
  'scripts/check-metrics.mjs': ['error_rate', 'inconclusive_rate', 'latency_p95_ms'],
  'scripts/redacted-log.mjs': ['allowed', 'disallowed field']
};
for (const [file, terms] of Object.entries(required)) {
  const body = await readFile(file, 'utf8');
  assert.ok(body.trim(), `${file} is empty`);
  for (const term of terms) assert.ok(body.toLowerCase().includes(term.toLowerCase()), `${file} missing safeguard/artifact marker: ${term}`);
}

const temp = await mkdtemp(path.join(os.tmpdir(), 'fotu-pilot-'));
try {
  const input = path.join(temp, 'labels.jsonl');
  const run = async contents => {
    await writeFile(input, contents);
    return spawnSync(process.execPath, ['scripts/evaluate-pilot.mjs', input], { encoding: 'utf8' });
  };
  let result = await run([
    '{"actual":"match","predicted":"match","stratum":"group_01"}',
    '{"actual":"match","predicted":"non_match","stratum":"group_01"}',
    '{"actual":"non_match","predicted":"match","stratum":"group_02"}',
    '{"actual":"non_match","predicted":"non_match","stratum":"group_02"}'
  ].join('\n'));
  assert.equal(result.status, 0, result.stderr);
  const metrics = JSON.parse(result.stdout);
  assert.equal(metrics.pooled.n, 4);
  assert.deepEqual(metrics.pooled.counts, { tp: 1, fp: 1, tn: 1, fn: 1 });
  assert.equal(metrics.pooled.precision, 0.5);
  assert.equal(metrics.pooled.recall, 0.5);
  assert.equal(metrics.strata.s001.n, 2);
  assert.equal(metrics.strata.s002.counts.fp, 1);
  assert.ok(!result.stdout.includes('group_01') && !result.stdout.includes('group_02'));
  for (const invalid of ['{"actual":"match","predicted":"match","stratum":"Alice"}', '{"actual":"match","predicted":"match","stratum":"alice@example.com"}', '{"actual":"match","predicted":"match","email":"x"}', '{"actual":"maybe","predicted":"match"}', '{']) {
    result = await run(invalid);
    assert.equal(result.status, 2, `malformed input unexpectedly accepted: ${invalid}`);
  }
  result = await run('{"actual":"match","predicted":"match"}\n{"actual":"non_match","predicted":"non_match","stratum":"group_01"}');
  assert.equal(result.status, 2, 'mixed stratified/unstratified rows must fail');
  result = spawnSync('sh', ['scripts/test-backup-restore-safety.sh'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
} finally { await rm(temp, { recursive: true, force: true }); }

console.log(`Pilot package validated: ${Object.keys(required).length} safeguards/artifacts and pooled, stratified, malformed-input metric cases. No pilot results generated.`);
