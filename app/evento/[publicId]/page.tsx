import { pool } from "@/lib/auth/store";
import Link from "next/link";
import Image from "next/image";
import Gallery from "./gallery";

export const dynamic = "force-dynamic";
export default async function PublicEvent({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const result = await pool.query(`SELECT title, description FROM events WHERE public_id = $1 AND status = 'published'
    AND face_indexing_enabled = true AND face_biometric_processing_authorized = true`, [publicId]);
  const event = result.rows[0] as { title: string; description: string } | undefined;
  if (!event) return <main className="site-shell"><p className="eyebrow">Fotu</p><h1>Este evento não está disponível.</h1></main>;
  return <main className="site-shell public-gallery"><nav className="nav"><Link className="brand" href="/" aria-label="Fotu, início"><Image className="brand-logo" src="/brand/fotu-logo.svg" alt="Fotu" width={142} height={38} priority /></Link><span className="nav-note">Galeria do evento</span></nav><header className="gallery-heading"><p className="eyebrow">A sua galeria</p><h1>{event.title}</h1>{event.description && <p className="hero-description">{event.description}</p>}</header><Gallery publicId={publicId}/></main>;
}
