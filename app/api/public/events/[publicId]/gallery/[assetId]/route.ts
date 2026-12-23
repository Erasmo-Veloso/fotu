import { pool } from "@/lib/auth/store";
import { createTemporaryDownloadUrl } from "@/lib/assets/s3";
import { isPublicId } from "@/lib/events/public-gallery";
import { displayObjectKey } from "@/lib/uploads/formats";

export const dynamic = "force-dynamic";
export async function GET(_request: Request, context: { params: Promise<{ publicId: string; assetId: string }> }) {
  const { publicId, assetId } = await context.params;
  if (!isPublicId(publicId) || !isPublicId(assetId)) return new Response(null, { status: 404 });
  const result = await pool.query(`SELECT a.object_key, a.content_type FROM assets a JOIN events e ON e.id = a.event_id
    WHERE e.public_id = $1 AND a.public_id = $2 AND e.status = 'published'
      AND e.public_gallery_enabled = true AND e.public_gallery_authorized_at IS NOT NULL
      AND a.status = 'uploaded'`, [publicId, assetId]);
  if (!result.rowCount) return new Response(null, { status: 404 });
  const url = await createTemporaryDownloadUrl(displayObjectKey(result.rows[0].object_key, result.rows[0].content_type));
  return new Response(null, { status: 307, headers: { Location: url, "Cache-Control": "private, no-store" } });
}
