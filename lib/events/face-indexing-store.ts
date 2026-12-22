import { pool } from "@/lib/auth/store";
import type { FaceIndexingAuthorization, FaceIndexingProducerStore } from "./face-indexing";

export const faceIndexingProducerStore: FaceIndexingProducerStore = {
  async configureAndEnqueue(accountId, eventPublicId, authorization: FaceIndexingAuthorization) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const ownedEvent = await client.query(
        "SELECT id FROM events WHERE account_id = $1 AND public_id = $2 FOR UPDATE",
        [accountId, eventPublicId],
      );
      const eventId = ownedEvent.rows[0]?.id as string | undefined;
      if (!eventId) {
        await client.query("ROLLBACK");
        return null;
      }

      if (!authorization.enabled) {
        await client.query(
          `UPDATE events SET face_indexing_enabled = false,
             face_biometric_processing_authorized = false,
             face_biometric_notice_version = NULL,
             face_biometric_authorized_at = NULL,
             face_biometric_authorized_by = NULL,
             updated_at = now() WHERE id = $1`,
          [eventId],
        );
        await client.query("COMMIT");
        return { enabled: false, jobsEnqueued: 0 };
      }

      await client.query(
        `UPDATE events SET face_indexing_enabled = true,
           face_biometric_processing_authorized = true,
           face_biometric_notice_version = $2,
           face_biometric_authorized_at = now(),
           face_biometric_authorized_by = $3,
           updated_at = now() WHERE id = $1`,
        [eventId, authorization.notice_version, accountId],
      );
      const inserted = await client.query(
        `INSERT INTO processing_jobs (account_id, event_id, asset_id, purpose)
         SELECT e.account_id, e.id, a.id, 'face_index'
         FROM events e JOIN assets a ON a.event_id = e.id AND a.account_id = e.account_id
         WHERE e.id = $1 AND e.account_id = $2 AND a.status = 'uploaded'
         ON CONFLICT (event_id, asset_id, purpose) DO UPDATE SET
           status = 'queued', attempts = 0, available_at = now(),
           lease_token = NULL, lease_expires_at = NULL, last_error = NULL,
           completed_at = NULL, updated_at = now()
         WHERE processing_jobs.status = 'failed'
         RETURNING id`,
        [eventId, accountId],
      );
      await client.query("COMMIT");
      return { enabled: true, jobsEnqueued: inserted.rowCount ?? inserted.rows.length };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
};
