"use client";
import { useState } from "react";
import PhotoCollection from "../photo-collection";

type PhotoPage = { photos: Array<{ id: string; url: string }>; nextOffset: number | null };
export default function PublicPhotos({ publicId, initial }: { publicId: string; initial: PhotoPage }) {
  const [page, setPage] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function more() {
    if (page.nextOffset === null) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/public/events/${publicId}/gallery?offset=${page.nextOffset}`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const next = await response.json() as PhotoPage;
      setPage(current => ({ photos: [...current.photos, ...next.photos.filter(p => !current.photos.some(c => c.id === p.id))], nextOffset: next.nextOffset }));
    } catch { setError("Não foi possível carregar mais fotografias. Tente novamente."); }
    finally { setBusy(false); }
  }
  return <section id="galeria-publica" className="public-photos-section" aria-labelledby="public-photos-title">
    <h2 id="public-photos-title">Fotografias do evento</h2>
    {!page.photos.length && <p className="hero-description">Ainda não há fotografias disponíveis.</p>}
    <PhotoCollection photos={page.photos.map(photo => ({ id: photo.id, src: photo.url }))}/>
    {error && <p role="alert" className="state-error">{error}</p>}
    {page.nextOffset !== null && <button className="button button-primary load-more" disabled={busy} onClick={more}>{busy ? "A carregar…" : "Ver mais fotografias"}</button>}
  </section>;
}
