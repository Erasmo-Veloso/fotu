import { pool } from "@/lib/auth/store";
import type { AssetStore } from "./handlers";

export const assetStore: AssetStore = {
  async ownsEvent(accountId, publicId) {
    const result = await pool.query("SELECT id FROM events WHERE account_id = $1 AND public_id = $2", [accountId, publicId]);
    return (result.rows[0] as { id: string } | undefined) ?? null;
  },
  async create(input) {
    const result = await pool.query("INSERT INTO assets (account_id, event_id, object_key, staging_key, content_type, size_bytes) VALUES ($1, $2, $3, $4, $5, $6) RETURNING public_id", [input.accountId, input.eventId, input.objectKey, input.stagingKey, input.contentType, input.sizeBytes]);
    return { publicId: result.rows[0].public_id as string };
  },
  async findForCompletion(accountId, eventPublicId, assetPublicId) {
    const result = await pool.query("SELECT a.id, a.object_key AS \"objectKey\", a.staging_key AS \"stagingKey\", a.content_type AS \"contentType\", a.status FROM assets a JOIN events e ON e.id = a.event_id WHERE a.account_id = $1 AND e.account_id = $1 AND e.public_id = $2 AND a.public_id = $3", [accountId, eventPublicId, assetPublicId]);
    return (result.rows[0] as { id: string; objectKey: string; stagingKey: string; contentType: string; status: "pending" | "uploaded" | "rejected" | "cleaning" } | undefined) ?? null;
  },
  async setStatus(assetId, status, verifiedSizeBytes) {
    await pool.query(`WITH updated AS (
      UPDATE assets SET status = $2, size_bytes = CASE WHEN $2 = 'uploaded' THEN $3 ELSE size_bytes END
      WHERE id = $1 AND status = 'pending' RETURNING id, event_id, account_id, status
    )
    INSERT INTO processing_jobs (account_id, event_id, asset_id, purpose)
    SELECT a.account_id, a.event_id, a.id, 'face_index' FROM updated a JOIN events e ON e.id = a.event_id
    WHERE a.status = 'uploaded' AND e.face_indexing_enabled AND e.face_biometric_processing_authorized
    ON CONFLICT (event_id, asset_id, purpose) DO NOTHING`, [assetId, status, verifiedSizeBytes ?? null]);
  },
  async claimExpiredPending() {
    const result = await pool.query(`
      WITH pending AS (
        SELECT id FROM assets WHERE status = 'pending' AND expires_at <= now()
        FOR UPDATE SKIP LOCKED
      ), claimed_pending AS (
        UPDATE assets a SET status = 'cleaning', cleanup_started_at = now()
        FROM pending p WHERE a.id = p.id RETURNING a.id, a.staging_key AS "stagingKey"
      ), stale AS (
        SELECT id FROM assets WHERE status = 'cleaning' AND cleanup_started_at <= now() - interval '5 minutes'
        FOR UPDATE SKIP LOCKED
      ), claimed_stale AS (
        UPDATE assets a SET cleanup_started_at = now()
        FROM stale s WHERE a.id = s.id RETURNING a.id, a.staging_key AS "stagingKey"
      )
      SELECT id, "stagingKey" FROM claimed_pending
      UNION ALL
      SELECT id, "stagingKey" FROM claimed_stale
    `);
    return result.rows as Array<{ id: string; stagingKey: string }>;
  },
  async finishCleanup(assetId) {
    await pool.query("UPDATE assets SET status = 'rejected' WHERE id = $1 AND status = 'cleaning'", [assetId]);
  },
};
