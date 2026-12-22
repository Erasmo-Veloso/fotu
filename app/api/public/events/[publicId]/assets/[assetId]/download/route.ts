import { pool } from "@/lib/auth/store";
import { createTemporaryDownloadUrl } from "@/lib/assets/s3";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ publicId: string; assetId: string }> };
export async function GET(request: Request, context: Context) {
  const { publicId, assetId } = await context.params;
  const sessionId = new URL(request.url).searchParams.get("session");
  if (!sessionId) return Response.json({ error: "Sessão necessária." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const result = await pool.query(`SELECT a.object_key FROM face_search_sessions s
    JOIN events e ON e.id = s.event_id
    JOIN assets a ON a.event_id = e.id AND a.public_id = $3
    WHERE e.public_id = $1 AND s.id = $2 AND s.event_id = e.id AND s.expires_at > now()
      AND s.results IS NOT NULL AND e.status = 'published' AND e.face_indexing_enabled = true
      AND e.face_biometric_processing_authorized = true AND a.status = 'uploaded'
      AND s.results @> jsonb_build_array(jsonb_build_object('asset_id', a.public_id::text))`, [publicId, sessionId, assetId]);
  if (!result.rows[0]) return Response.json({ error: "Fotografia indisponível ou sessão expirada." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const url = await createTemporaryDownloadUrl(result.rows[0].object_key as string);
  return Response.json({ url, expires_in: 60 }, { headers: { "Cache-Control": "no-store" } });
}
