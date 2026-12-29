#!/usr/bin/env node
// Example structured log emitter: accepts an allowlisted operational event only.
const allowed = new Set(['event', 'status', 'duration_ms', 'service', 'version']);
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', () => {
  try {
    const value = JSON.parse(input);
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
    const out = { timestamp: new Date().toISOString() };
    for (const [key, val] of Object.entries(value)) {
      if (!allowed.has(key) || !['string', 'number'].includes(typeof val)) throw new Error(`disallowed field: ${key}`);
      out[key] = val;
    }
    if (!out.event || !out.status) throw new Error('event and status are required');
    console.log(JSON.stringify(out));
  } catch (error) { console.error(error.message || 'invalid log input'); process.exitCode = 2; }
});
