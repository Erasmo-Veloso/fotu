#!/usr/bin/env node
// Aggregate binary match decisions. Input must contain labels only; never put biometrics here.
import { readFile } from 'node:fs/promises';

const path = process.argv[2];
if (!path) {
  console.error('Usage: node scripts/evaluate-pilot.mjs <consented-labels.jsonl>');
  process.exit(2);
}
const counts = { tp: 0, fp: 0, tn: 0, fn: 0 };
try {
  const raw = await readFile(path, 'utf8');
  for (const [i, line] of raw.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { throw new Error(`line ${i + 1}: invalid JSON`); }
    if (Object.keys(row).sort().join(',') !== 'actual,predicted' ||
        !['match', 'non_match'].includes(row.actual) || !['match', 'non_match'].includes(row.predicted)) {
      throw new Error(`line ${i + 1}: expected only actual and predicted (match|non_match)`);
    }
    const key = row.actual === 'match' ? (row.predicted === 'match' ? 'tp' : 'fn') : (row.predicted === 'match' ? 'fp' : 'tn');
    counts[key]++;
  }
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
const ratio = (n, d) => d ? n / d : null;
const result = {
  n: Object.values(counts).reduce((a, b) => a + b, 0),
  counts,
  precision: ratio(counts.tp, counts.tp + counts.fp),
  recall: ratio(counts.tp, counts.tp + counts.fn),
  false_positive_rate: ratio(counts.fp, counts.fp + counts.tn),
  false_negative_rate: ratio(counts.fn, counts.fn + counts.tp),
  note: 'Aggregate only. Null means denominator is zero. No benchmark or production result is implied.'
};
console.log(JSON.stringify(result, null, 2));
