import { getCurrentAccount } from "@/lib/auth/session";
import { pool } from "@/lib/auth/store";
import { driveCheckIds } from "@/lib/uploads/drive";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ publicId: string }> }) {
  const account = await getCurrentAccount();
  if (!account) return Response.json({ error: "Autenticação necessária." }, { status: 401 });
  const { publicId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(publicId)) {
    return Response.json({ error: "Evento não encontrado." }, { status: 404 });
  }
  const body = await request.json().catch(() => null);
  const ids = driveCheckIds(body?.source_ids);
  if (!ids) return Response.json({ error: "Lista de ficheiros inválida." }, { status: 400 });
  const result = await pool.query(`SELECT a.source_file_id FROM events e
    LEFT JOIN assets a ON a.event_id = e.id AND a.account_id = e.account_id
      AND a.source_provider = 'google_drive' AND a.status = 'uploaded' AND a.source_file_id = ANY($3::text[])
    WHERE e.account_id = $1 AND e.public_id = $2`, [account.id, publicId, ids]);
  if (!result.rows.length) return Response.json({ error: "Evento não encontrado." }, { status: 404 });
  return Response.json({ existing_ids: result.rows.map(row => row.source_file_id).filter(Boolean) });
}
