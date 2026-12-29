#!/usr/bin/env node
// Validate a local disposable PostgreSQL restore target without printing credentials/URL.
const raw = process.argv[2];
if (!raw) { console.error('RESTORE_DATABASE_URL is required'); process.exit(2); }
try {
  const url = new URL(raw);
  const database = decodeURIComponent(url.pathname.slice(1));
  const user = decodeURIComponent(url.username);
  const host = url.hostname.toLowerCase();
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error();
  if (database !== 'fotu_restore_check') throw new Error();
  if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host)) throw new Error();
  if (user !== 'fotu_restore_check') throw new Error();
  if (url.port && url.port !== '5432') throw new Error();
  if (url.search || url.hash) throw new Error();
  process.stdout.write('restore target approved: local disposable database\n');
} catch {
  console.error('Unsafe restore target: require PostgreSQL URL to local host, port 5432, user and database fotu_restore_check, with no options or fragment');
  process.exit(2);
}
