#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
const [metricsPath, limitsPath] = process.argv.slice(2);
if (!metricsPath || !limitsPath) { console.error('Usage: node scripts/check-metrics.mjs <aggregate-metrics.json> <limits.json>'); process.exit(2); }
try {
  const metrics = JSON.parse(await readFile(metricsPath, 'utf8'));
  const limits = JSON.parse(await readFile(limitsPath, 'utf8'));
  for (const key of ['error_rate', 'inconclusive_rate', 'latency_p95_ms']) if (!Number.isFinite(metrics[key]) || !Number.isFinite(limits[key])) throw new Error(`missing numeric metric/limit: ${key}`);
  const failed = ['error_rate', 'inconclusive_rate', 'latency_p95_ms'].filter(k => metrics[k] > limits[k]);
  console.log(JSON.stringify({ check: 'metrics_thresholds', status: failed.length ? 'fail' : 'ok', failed }));
  if (failed.length) process.exitCode = 1;
} catch (error) { console.error(error.message); process.exitCode = 2; }
