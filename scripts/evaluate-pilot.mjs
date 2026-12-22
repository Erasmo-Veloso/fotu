#!/usr/bin/env node
// Aggregate binary decisions only. Never accept biometric or participant identifiers.
import { readFile } from 'node:fs/promises';

const LABEL = /^group_(0[1-9]|1[0-9]|20)$/;
const EMPTY = () => ({ tp: 0, fp: 0, tn: 0, fn: 0 });
const ratio = (n, d) => d ? n / d : null;
function summarize(counts) {
  return {
    n: Object.values(counts).reduce((a, b) => a + b, 0), counts,
    precision: ratio(counts.tp, counts.tp + counts.fp),
    recall: ratio(counts.tp, counts.tp + counts.fn),
    false_positive_rate: ratio(counts.fp, counts.fp + counts.tn),
    false_negative_rate: ratio(counts.fn, counts.fn + counts.tp)
  };
}
function validateRow(row, line) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`line ${line}: expected JSON object`);
  const keys = Object.keys(row).sort().join(',');
  if (!['actual,predicted', 'actual,predicted,stratum'].includes(keys))
    throw new Error(`line ${line}: only actual, predicted, and optional stratum are allowed`);
  if (!['match', 'non_match'].includes(row.actual) || !['match', 'non_match'].includes(row.predicted))
    throw new Error(`line ${line}: actual and predicted must be match|non_match`);
  if ('stratum' in row && (typeof row.stratum !== 'string' || !LABEL.test(row.stratum)))
    throw new Error(`line ${line}: stratum must be a pre-mapped group_01..group_20 code; names and identifiers are not accepted`);
}

const path = process.argv[2];
if (!path) {
  console.error('Usage: node scripts/evaluate-pilot.mjs <consented-labels.jsonl>');
  process.exit(2);
}
try {
  const pooled = EMPTY();
  const strata = new Map();
  let stratified;
  const raw = await readFile(path, 'utf8');
  for (const [i, line] of raw.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { throw new Error(`line ${i + 1}: invalid JSON`); }
    validateRow(row, i + 1);
    const hasStratum = 'stratum' in row;
    if (stratified !== undefined && stratified !== hasStratum) throw new Error(`line ${i + 1}: cannot mix stratified and unstratified rows`);
    stratified = hasStratum;
    const key = row.actual === 'match' ? (row.predicted === 'match' ? 'tp' : 'fn') : (row.predicted === 'match' ? 'fp' : 'tn');
    pooled[key]++;
    if ('stratum' in row) {
      const sourceIndex = Number(row.stratum.slice('group_'.length));
      const label = `s${String(sourceIndex).padStart(3, '0')}`;
      const counts = strata.get(label) ?? EMPTY();
      counts[key]++;
      strata.set(label, counts);
    }
  }
  console.log(JSON.stringify({ pooled: summarize(pooled), strata: Object.fromEntries([...strata].sort(([a], [b]) => a.localeCompare(b)).map(([label, counts]) => [label, summarize(counts)])), note: 'Aggregates only; null means denominator zero. No benchmark or production result is implied.' }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
