import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? undefined : process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : undefined });
const directory = path.join(process.cwd(), "db", "migrations");
const names = (await readdir(directory)).filter((name) => /^\d+_[a-z0-9_-]+\.sql$/i.test(name)).sort();
try {
  const client = await pool.connect();
  try {
    await client.query("CREATE TABLE IF NOT EXISTS fotu_schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    for (const name of names) {
      await client.query("BEGIN");
      try {
        await client.query("SELECT pg_advisory_xact_lock(hashtext('fotu_schema_migrations'))");
        const existing = await client.query("SELECT 1 FROM fotu_schema_migrations WHERE name = $1", [name]);
        if (existing.rowCount) { await client.query("COMMIT"); continue; }
        await client.query(await readFile(path.join(directory, name), "utf8"));
        await client.query("INSERT INTO fotu_schema_migrations (name) VALUES ($1)", [name]);
        await client.query("COMMIT");
        console.info(`Migração aplicada: ${name}`);
      } catch (error) { await client.query("ROLLBACK"); throw error; }
    }
  } finally { client.release(); }
} finally { await pool.end(); }
