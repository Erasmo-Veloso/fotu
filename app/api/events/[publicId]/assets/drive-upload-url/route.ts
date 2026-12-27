import { randomUUID } from "node:crypto";
import { getCurrentAccount } from "@/lib/auth/session";
import { pool } from "@/lib/auth/store";
import { IMAGE_TYPES, MAX_ASSET_SIZE_BYTES } from "@/lib/assets/handlers";
import { s3UploadSigner } from "@/lib/assets/s3";
import { validDriveFileId } from "@/lib/uploads/drive";

export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{ publicId: string }> }) {
  const account = await getCurrentAccount();
  if (!account) return Response.json({ error: "Autenticação necessária." }, { status: 401 });
  const { publicId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publicId)) {
    return Response.json({ error: "Evento não encontrado." }, { status: 404 });
  }
  const body = await request.json().catch(() => null);
  const { filename, content_type: contentType, size_bytes: size, source_id: sourceId } = body ?? {};
  const extension = typeof filename === "string" ? filename.slice(filename.lastIndexOf(".")).toLowerCase() : "";
  if (!validDriveFileId(sourceId) ||
    typeof filename !== "string" || filename.length > 255 || /[\\/]/.test(filename) ||
    typeof contentType !== "string" || IMAGE_TYPES[extension] !== contentType ||
    !Number.isSafeInteger(size) || size < 1 || size > MAX_ASSET_SIZE_BYTES) {
    return Response.json({ error: "Ficheiro de origem inválido." }, { status: 400 });
  }
  const event = await pool.query("SELECT id FROM events WHERE account_id = $1 AND public_id = $2", [account.id, publicId]);
  if (!event.rows[0]) return Response.json({ error: "Evento não encontrado." }, { status: 404 });
  const eventId = event.rows[0].id as string;
  await pool.query(`UPDATE assets SET source_provider = NULL, source_file_id = NULL
    WHERE event_id = $1 AND account_id = $2 AND source_provider = 'google_drive' AND source_file_id = $3 AND status = 'rejected'`, [eventId, account.id, sourceId]);
  await pool.query(`INSERT INTO assets (account_id, event_id, object_key, staging_key, content_type, size_bytes, source_provider, source_file_id)
    VALUES ($1, $2, $3, $4, $5, $6, 'google_drive', $7)
    ON CONFLICT (event_id, source_provider, source_file_id) WHERE source_provider IS NOT NULL DO NOTHING`,
    [account.id, eventId, `events/${eventId}/${randomUUID()}${extension}`, `staging/${eventId}/${randomUUID()}${extension}`, contentType, size, sourceId]);
  const result = await pool.query(`SELECT public_id, staging_key, status, content_type FROM assets
    WHERE event_id = $1 AND account_id = $2 AND source_provider = 'google_drive' AND source_file_id = $3`, [eventId, account.id, sourceId]);
  const asset = result.rows[0];
  if (asset.status === "uploaded") return Response.json({ asset_id: asset.public_id, status: "uploaded" });
  if (asset.status !== "pending" || asset.content_type !== contentType) {
    return Response.json({ error: "A importação anterior expirou ou foi recusada." }, { status: 409 });
  }
  const upload = await s3UploadSigner.signPut({ key: asset.staging_key, contentType });
  return Response.json({ asset_id: asset.public_id, status: "pending", upload_url: upload.url, method: "PUT", headers: { "content-type": contentType } });
}
