import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const required = [
  'docs/pilot-readiness.md', 'docs/pilot-run-checklist.md',
  'docs/pilot-incident-template.md', 'docs/pilot-improvements-template.md',
  'scripts/evaluate-pilot.mjs'
];
for (const file of required) {
  const body = await readFile(file, 'utf8');
  if (!body.trim()) throw new Error(`Missing or empty: ${file}`);
}
const result = spawnSync(process.execPath, ['scripts/evaluate-pilot.mjs'], { encoding: 'utf8' });
if (result.status !== 2 || !result.stderr.includes('Usage:')) throw new Error('Evaluator CLI usage validation failed');
console.log(`Pilot package validated: ${required.length} required files and evaluator CLI.`);
