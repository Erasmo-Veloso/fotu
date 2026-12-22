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
    return (result.rows[0] as { id: string; objectKey: string; stagingKey: string; contentType: string; status: "pending" | "uploaded" | "rejected" } | undefined) ?? null;
  },
  async setStatus(assetId, status, verifiedSizeBytes) {
    await pool.query("UPDATE assets SET status = $2, size_bytes = CASE WHEN $2 = 'uploaded' THEN $3 ELSE size_bytes END WHERE id = $1 AND status = 'pending'", [assetId, status, verifiedSizeBytes ?? null]);
  },
};
