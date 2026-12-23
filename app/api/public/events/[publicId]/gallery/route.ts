import { pool } from "@/lib/auth/store";
import { getPublicGalleryPage, isPublicId } from "@/lib/events/public-gallery";

export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await context.params;
  const rawOffset = new URL(request.url).searchParams.get("offset") ?? "0";
  if (!isPublicId(publicId) || !/^\d{1,7}$/.test(rawOffset)) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const event = await pool.query(`SELECT id FROM events WHERE public_id = $1 AND status = 'published'
    AND public_gallery_enabled = true AND public_gallery_authorized_at IS NOT NULL`, [publicId]);
  if (!event.rowCount) return Response.json({ error: "Galeria indisponível." }, { status: 404 });
  const page = await getPublicGalleryPage(publicId, Number(rawOffset));
  if (!page) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  return Response.json(page, { headers: { "Cache-Control": "private, no-store" } });
}
