import { pool } from "@/lib/auth/store";

export const GALLERY_PAGE_SIZE = 30;
export const isPublicId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export async function getPublicGalleryPage(publicId: string, offset: number) {
  if (!isPublicId(publicId) || !Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) return null;
  const result = await pool.query(`SELECT a.public_id FROM assets a
    JOIN events e ON e.id = a.event_id
    WHERE e.public_id = $1 AND e.status = 'published' AND e.public_gallery_enabled = true
      AND e.public_gallery_authorized_at IS NOT NULL AND a.status = 'uploaded'
    ORDER BY a.created_at DESC, a.id DESC LIMIT $2 OFFSET $3`, [publicId, GALLERY_PAGE_SIZE + 1, offset]);
  const photos = result.rows.slice(0, GALLERY_PAGE_SIZE).map(row => ({
    id: row.public_id as string, url: `/api/public/events/${publicId}/gallery/${row.public_id}`,
  }));
  return { photos, nextOffset: result.rows.length > GALLERY_PAGE_SIZE ? offset + GALLERY_PAGE_SIZE : null };
}
