import { pool } from "@/lib/auth/store";
import type { EventInput, EventRecord, EventStore } from "./handlers";

const columns = "public_id, title, description, status, starts_at, ends_at, created_at, updated_at";
export const eventStore: EventStore = {
  async list(accountId) { const result = await pool.query(`SELECT ${columns} FROM events WHERE account_id = $1 ORDER BY created_at DESC`, [accountId]); return result.rows as EventRecord[]; },
  async create(accountId, input) {
    const result = await pool.query(`INSERT INTO events (account_id, title, description, status, starts_at, ends_at) VALUES ($1, $2, $3, COALESCE($4, 'draft'), $5, $6) RETURNING ${columns}`, [accountId, input.title, input.description ?? "", input.status ?? null, input.starts_at ?? null, input.ends_at ?? null]); return result.rows[0] as EventRecord;
  },
  async find(accountId, publicId) { const result = await pool.query(`SELECT ${columns} FROM events WHERE account_id = $1 AND public_id = $2`, [accountId, publicId]); return (result.rows[0] as EventRecord | undefined) ?? null; },
  async update(accountId, publicId, input: EventInput) {
    const result = await pool.query(`UPDATE events SET title = COALESCE($3, title), description = COALESCE($4, description), status = COALESCE($5, status), starts_at = CASE WHEN $6 THEN $7::timestamptz ELSE starts_at END, ends_at = CASE WHEN $8 THEN $9::timestamptz ELSE ends_at END, updated_at = now() WHERE account_id = $1 AND public_id = $2 AND (CASE WHEN $8 THEN $9::timestamptz ELSE ends_at END IS NULL OR CASE WHEN $6 THEN $7::timestamptz ELSE starts_at END IS NULL OR CASE WHEN $8 THEN $9::timestamptz ELSE ends_at END >= CASE WHEN $6 THEN $7::timestamptz ELSE starts_at END) RETURNING ${columns}`, [accountId, publicId, input.title ?? null, input.description ?? null, input.status ?? null, input.starts_at !== undefined, input.starts_at ?? null, input.ends_at !== undefined, input.ends_at ?? null]); return (result.rows[0] as EventRecord | undefined) ?? null;
  },
};
