import { pool } from "@/lib/auth/store";
import { SEARCH_NOTICE_VERSION, type PublicSearchResult, type PublicSearchStore } from "./handlers";

export const publicSearchStore: PublicSearchStore = {
  async event(publicId) {
    const row = await pool.query(`SELECT id, face_search_threshold FROM events
      WHERE public_id = $1 AND status = 'published' AND face_indexing_enabled = true
        AND face_biometric_processing_authorized = true`, [publicId]);
    const event = row.rows[0];
    return event ? { id: event.id as string, threshold: Number(event.face_search_threshold) } : null;
  },
  async createSession(eventId, noticeVersion) {
    const result = await pool.query(`INSERT INTO face_search_sessions(event_id, consented_at, consent_notice_version)
      SELECT id, now(), $2 FROM events WHERE id = $1 AND status = 'published'
        AND face_indexing_enabled = true AND face_biometric_processing_authorized = true AND $2 = $3
      RETURNING id`, [eventId, noticeVersion, SEARCH_NOTICE_VERSION]);
    return (result.rows[0] as { id: string } | undefined) ?? null;
  },
  async finishSession(sessionId, eventId, result: PublicSearchResult) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const session = await client.query(`SELECT s.id FROM face_search_sessions s JOIN events e ON e.id = s.event_id
        WHERE s.id = $1 AND s.event_id = $2 AND s.expires_at > now() AND s.consented_at IS NOT NULL
          AND s.consent_notice_version = $3 AND e.status = 'published'
          AND e.face_indexing_enabled = true AND e.face_biometric_processing_authorized = true
        FOR UPDATE OF s, e`, [sessionId, eventId, SEARCH_NOTICE_VERSION]);
      if (!session.rows[0]) { await client.query("ROLLBACK"); return false; }
      await client.query(`UPDATE face_search_sessions s SET result_status = CASE
        WHEN $4 = 'ambiguous' THEN 'ambiguous'
        WHEN EXISTS (SELECT 1 FROM assets a WHERE a.event_id = s.event_id AND a.status = 'uploaded'
          AND a.public_id = ANY($3::uuid[])) THEN 'matches' ELSE 'no_results' END, results = (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('asset_id', a.public_id)), '[]'::jsonb)
        FROM assets a WHERE a.event_id = s.event_id AND a.status = 'uploaded'
          AND a.public_id = ANY($3::uuid[])
      ), expires_at = LEAST(expires_at, now() + interval '15 minutes')
        WHERE s.id = $1 AND s.event_id = $2`, [sessionId, eventId, result.results.map((item) => item.asset_id), result.status]);
      await client.query("COMMIT");
      return true;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  },
  async readSession(sessionId, eventId) {
    const row = await pool.query(`SELECT results, result_status FROM face_search_sessions
      WHERE id = $1 AND event_id = $2 AND expires_at > now() AND results IS NOT NULL`, [sessionId, eventId]);
    const results = row.rows[0]?.results as PublicSearchResult["results"] | undefined;
    if (!results) return null;
    return { status: row.rows[0].result_status as PublicSearchResult["status"], results };
  },
  async deleteSession(sessionId, eventId) {
    const row = await pool.query("DELETE FROM face_search_sessions WHERE id = $1 AND event_id = $2 RETURNING id", [sessionId, eventId]);
    return row.rowCount === 1;
  },
};

export async function deleteExpiredSearchSessions(): Promise<number> {
  const result = await pool.query("DELETE FROM face_search_sessions WHERE expires_at <= now()");
  return result.rowCount ?? 0;
}
