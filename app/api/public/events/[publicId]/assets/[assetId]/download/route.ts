import { pool } from "@/lib/auth/store";
import { createTemporaryDownloadUrl } from "@/lib/assets/s3";
import { createDownloadHandler } from "@/lib/search/download";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ publicId: string; assetId: string }> };
const download = createDownloadHandler({ async findAuthorizedAsset(publicId, sessionId, assetId) {
  const result = await pool.query(`SELECT a.object_key FROM face_search_sessions s
    JOIN events e ON e.id = s.event_id
    JOIN assets a ON a.event_id = e.id AND a.public_id = $3
    WHERE e.public_id = $1 AND s.id = $2 AND s.event_id = e.id AND s.expires_at > now()
      AND s.results IS NOT NULL AND e.status = 'published' AND e.face_indexing_enabled = true
      AND e.face_biometric_processing_authorized = true AND a.status = 'uploaded'
      AND s.results @> jsonb_build_array(jsonb_build_object('asset_id', a.public_id::text))`, [publicId, sessionId, assetId]);
  return result.rows[0]?.object_key as string | undefined ?? null;
} }, createTemporaryDownloadUrl);
export async function GET(request: Request, context: Context) {
  const { publicId, assetId } = await context.params;
  const authorization = request.headers.get("authorization") ?? "";
  const sessionId = /^Bearer ([0-9a-f-]{36})$/i.exec(authorization)?.[1] ?? null;
  return download(publicId, assetId, sessionId);
}
