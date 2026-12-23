"use client";

import { useEffect, useRef, useState } from "react";

type Photo = { id: string; src?: string; failed?: boolean };

export default function PhotoCollection({ photos, onRetry, onDownload, downloadErrors }: {
  photos: Photo[];
  onRetry?: (id: string) => void;
  onDownload?: (id: string) => void;
  downloadErrors?: Record<string, boolean>;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  function close() {
    setIndex(null);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  return <>
    <div className="photo-masonry">
      {photos.map((photo, i) => <button key={photo.id} type="button" className="photo-tile"
        aria-label={`Ver fotografia ${i + 1}`} onClick={event => { trigger.current = event.currentTarget; setIndex(i); }}>
        {photo.src ? <img src={photo.src} alt="" loading="lazy" decoding="async"/> :
          <span className="photo-tile-placeholder">{photo.failed ? "Fotografia indisponível" : "A carregar…"}</span>}
      </button>)}
    </div>
    {index !== null && photos[index] && <PhotoViewer photos={photos} index={index} onChange={setIndex}
      onClose={close} onRetry={onRetry} onDownload={onDownload} downloadErrors={downloadErrors}/>}
  </>;
}

function PhotoViewer({ photos, index, onChange, onClose, onRetry, onDownload, downloadErrors }: {
  photos: Photo[]; index: number; onChange: (index: number) => void; onClose: () => void;
  onRetry?: (id: string) => void; onDownload?: (id: string) => void; downloadErrors?: Record<string, boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const photo = photos[index];
  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = "hidden";
    return () => { element?.close(); document.body.style.overflow = previousOverflow; };
  }, []);
  function move(direction: number) {
    const next = index + direction;
    if (next >= 0 && next < photos.length) onChange(next);
  }
  return <dialog ref={dialog} className="photo-viewer" aria-label="Visualizador de fotografias"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault(); move(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
    <div className="viewer-header">
      <span role="status" aria-live="polite">{index + 1} / {photos.length}</span>
      <button type="button" className="viewer-icon" onClick={onClose} aria-label="Fechar visualizador">×</button>
    </div>
    <div className="viewer-stage"
      onTouchStart={event => { const t = event.touches[0]; touchStart.current = { x: t.clientX, y: t.clientY }; }}
      onTouchEnd={event => {
        const start = touchStart.current; touchStart.current = null;
        if (!start) return;
        const t = event.changedTouches[0], dx = t.clientX - start.x, dy = t.clientY - start.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
      }}>
      {photo.src ? <img key={photo.id} src={photo.src} alt={`Fotografia ${index + 1} do evento`}/> :
        <div className="viewer-placeholder">{photo.failed ? "Não foi possível carregar a fotografia." : "A carregar fotografia…"}
          {photo.failed && onRetry && <button type="button" onClick={() => onRetry(photo.id)}>Tentar novamente</button>}
        </div>}
      <button type="button" className="viewer-icon viewer-prev" aria-label="Fotografia anterior" disabled={index === 0} onClick={() => move(-1)}>‹</button>
      <button type="button" className="viewer-icon viewer-next" aria-label="Fotografia seguinte" disabled={index === photos.length - 1} onClick={() => move(1)}>›</button>
    </div>
    {onDownload && <div className="viewer-footer">
      {downloadErrors?.[photo.id] && <span role="alert">Falha no descarregamento.</span>}
      <button type="button" onClick={() => onDownload(photo.id)} disabled={!photo.src}>Descarregar</button>
    </div>}
  </dialog>;
}
