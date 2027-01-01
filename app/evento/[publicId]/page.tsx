import { pool } from "@/lib/auth/store";
import Link from "next/link";
import Image from "next/image";
import Gallery from "./gallery";
import PublicPhotos from "./public-photos";
import { getPublicGalleryPage, isPublicId } from "@/lib/events/public-gallery";

export const dynamic = "force-dynamic";
export default async function PublicEvent({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  if (!isPublicId(publicId)) return <main className="site-shell"><h1>Este evento não está disponível.</h1></main>;
  const result = await pool.query(`SELECT title, description, public_gallery_enabled,
    (face_indexing_enabled AND face_biometric_processing_authorized) AS search_enabled
    FROM events WHERE public_id = $1 AND status = 'published'
    AND (public_gallery_enabled OR (face_indexing_enabled AND face_biometric_processing_authorized))`, [publicId]);
  const event = result.rows[0] as { title: string; description: string; public_gallery_enabled: boolean; search_enabled: boolean } | undefined;
  if (!event) return <main className="site-shell"><p className="eyebrow">Fotu</p><h1>Este evento não está disponível.</h1></main>;
  const photos = event.public_gallery_enabled ? await getPublicGalleryPage(publicId, 0) : null;
  const searchConfigured = Boolean(process.env.FOTU_FACE_SEARCH_URL && process.env.FOTU_FACE_SEARCH_TOKEN);
  return <main className="site-shell public-gallery"><nav className="nav"><Link className="brand" href="/" aria-label="Fotu, início"><Image className="brand-logo" src="/brand/fotu-logo.svg" alt="Fotu" width={142} height={38} priority /></Link><span className="nav-note">Galeria do evento</span></nav>
    <header className="gallery-heading"><p className="eyebrow">Galeria do evento</p><h1>{event.title}</h1>{event.description && <p className="hero-description">{event.description}</p>}
    </header>
    {event.search_enabled && (searchConfigured ? <div id="pesquisa" className="public-search-section"><Gallery publicId={publicId} galleryAvailable={Boolean(photos)}/></div> :
      <p className="workspace-hint">A pesquisa por selfie está temporariamente indisponível.</p>)}
    {photos && <PublicPhotos publicId={publicId} initial={photos}/>}
    <footer className="legal-footer"><Link href="/privacidade">Privacidade</Link><Link href="/termos">Termos de Uso</Link><a href="mailto:info@fotu.it.ao">Contacto</a></footer>
  </main>;
}
