import { pool } from "@/lib/auth/store";
import type { AssetStore } from "./handlers";

export const assetStore: AssetStore = {
  async ownsEvent(accountId, publicId) {
    const result = await pool.query("SELECT id FROM events WHERE account_id = $1 AND public_id = $2", [accountId, publicId]);
    return (result.rows[0] as { id: string } | undefined) ?? null;
  },
  async create(input) {
    const result = await pool.query("INSERT INTO assets (account_id, event_id, object_key, content_type, size_bytes) VALUES ($1, $2, $3, $4, $5) RETURNING public_id", [input.accountId, input.eventId, input.objectKey, input.contentType, input.sizeBytes]);
    return { publicId: result.rows[0].public_id as string };
  },
};
