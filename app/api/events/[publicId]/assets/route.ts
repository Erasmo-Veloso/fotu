import { getCurrentAccount } from "@/lib/auth/session";
import { pool } from "@/lib/auth/store";
import { createTemporaryDownloadUrl } from "@/lib/assets/s3";
import { displayObjectKey } from "@/lib/uploads/formats";

export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ publicId: string }> }) {
  const account = await getCurrentAccount();
  if (!account) return Response.json({ error: "Autenticação necessária." }, { status: 401 });
  const { publicId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publicId)) return Response.json({ error: "Evento não encontrado." }, { status: 404 });
  const event = await pool.query("SELECT id FROM events WHERE account_id = $1 AND public_id = $2", [account.id, publicId]);
  if (!event.rows[0]) return Response.json({ error: "Evento não encontrado." }, { status: 404 });
  const offset = Number(new URL(request.url).searchParams.get("offset") ?? "0");
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) return Response.json({ error: "Página inválida." }, { status: 400 });
  const [result, count] = await Promise.all([
    pool.query(`SELECT a.public_id, a.object_key, a.content_type, a.size_bytes, a.status, a.created_at, j.status AS job_status
      FROM assets a LEFT JOIN processing_jobs j ON j.asset_id = a.id AND j.event_id = a.event_id AND j.purpose = 'face_index'
      WHERE a.account_id = $1 AND a.event_id = $2 AND a.status = 'uploaded'
      ORDER BY a.created_at DESC, a.id DESC LIMIT 60 OFFSET $3`, [account.id, event.rows[0].id, offset]),
    pool.query("SELECT count(*)::integer AS total FROM assets WHERE account_id = $1 AND event_id = $2 AND status = 'uploaded'", [account.id, event.rows[0].id]),
  ]);
  const assets = await Promise.all(result.rows.map(async row => ({
    public_id: row.public_id, content_type: row.content_type, size_bytes: Number(row.size_bytes), status: row.status, created_at: row.created_at,
    job_status: row.job_status, preview_url: await createTemporaryDownloadUrl(displayObjectKey(row.object_key, row.content_type)),
  })));
  return Response.json({ assets, total: count.rows[0].total, page_size: 60 }, { headers: { "Cache-Control": "private, no-store" } });
}
