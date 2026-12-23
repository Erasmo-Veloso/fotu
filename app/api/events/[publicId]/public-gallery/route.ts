import { getCurrentAccount } from "@/lib/auth/session";
import { pool } from "@/lib/auth/store";

export const dynamic = "force-dynamic";
export async function PUT(request: Request, context: { params: Promise<{ publicId: string }> }) {
  const account = await getCurrentAccount();
  if (!account) return Response.json({ error: "Autenticação necessária." }, { status: 401 });
  const { publicId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publicId)) return Response.json({ error: "Evento não encontrado." }, { status: 404 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Dados inválidos." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "Dados inválidos." }, { status: 400 });
  const { enabled, publication_authorized } = body as Record<string, unknown>;
  if (typeof enabled !== "boolean" || (enabled && publication_authorized !== true)) {
    return Response.json({ error: "Confirme a autorização de publicação." }, { status: 400 });
  }
  const result = await pool.query(`UPDATE events SET public_gallery_enabled = $3,
    public_gallery_authorized_at = CASE WHEN $3 THEN now() ELSE NULL END,
    public_gallery_authorized_by = CASE WHEN $3 THEN $1::uuid ELSE NULL END, updated_at = now()
    WHERE account_id = $1 AND public_id = $2 RETURNING public_id`, [account.id, publicId, enabled]);
  if (!result.rowCount) return Response.json({ error: "Evento não encontrado." }, { status: 404 });
  return Response.json({ public_gallery_enabled: enabled });
}
