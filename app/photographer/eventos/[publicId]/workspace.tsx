"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { EventRecord, EventStatus } from "@/lib/events/handlers";
import { eventDate, statusNames } from "../../event-overview";
import { StudioIcon } from "../../studio-shell";
import BulkUpload from "./bulk-upload";
import ShareLinkButton from "./share-link-button";

type Asset = { public_id: string; status: string; size_bytes: number; preview_url: string | null; job_status: string | null };
const noticeVersion = "event-face-notice-v1";
async function api<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(url, { method, cache: "no-store", ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
  if (response.status === 401) throw new Error("A sessão expirou. Inicie sessão novamente.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "O pedido falhou. Tente novamente.");
  return data as T;
}
const jobNames: Record<string, string> = { queued: "Na fila", running: "Em processamento", succeeded: "Concluído", failed: "Falhou" };
const message = (error: unknown) => error instanceof Error ? error.message : "O pedido falhou. Tente novamente.";

export default function EventWorkspace({ initialEvent, initialEnabled, initialVersion, initialPublicGallery }: { initialEvent: EventRecord; initialEnabled: boolean; initialVersion: string; initialPublicGallery: boolean }) {
  const [event, setEvent] = useState(initialEvent);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [version, setVersion] = useState(initialVersion);
  const [approved, setApproved] = useState(false);
  const [publicGallery, setPublicGallery] = useState(initialPublicGallery);
  const [publicApproved, setPublicApproved] = useState(false);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [assetTotal, setAssetTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"photos" | "settings">("photos");
  const base = `/api/events/${event.public_id}`;
  const refresh = useCallback(async () => {
    const a = await api<{ assets: Asset[]; total: number }>(`${base}/assets?offset=${offset}`);
    setAssets(a.assets); setAssetTotal(a.total);
  }, [base, offset]);
  useEffect(() => {
    const update = () => { refresh().catch(err => setError(message(err))); };
    update(); const timer = window.setInterval(update, 15000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function updateStatus(status: EventStatus) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api<{ event: EventRecord }>(base, "PATCH", { status });
      setEvent(result.event); setNotice(status === "published" ? "Evento publicado." : "Estado actualizado.");
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }
  async function configureFace(next: boolean) {
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`${base}/face-indexing`, "PUT", next ? { enabled: true, biometric_processing_authorized: true, organizer_approved: true, notice_version: noticeVersion } : { enabled: false });
      setEnabled(next); setVersion(next ? noticeVersion : ""); setApproved(false);
      setNotice(next ? "Indexação activada. As fotografias disponíveis foram colocadas na fila." : "Indexação desactivada.");
      await refresh();
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }
  async function configurePublicGallery(next: boolean) {
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`${base}/public-gallery`, "PUT", next ? { enabled: true, publication_authorized: true } : { enabled: false });
      setPublicGallery(next); setPublicApproved(false);
      setNotice(next ? "Galeria pública activada para este evento." : "Galeria pública desactivada.");
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }
  async function saveDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const data = new FormData(e.currentTarget); setBusy(true); setError("");
    try {
      const date = String(data.get("date") || "");
      const result = await api<{ event: EventRecord }>(base, "PATCH", { title: data.get("title"), description: data.get("description"), starts_at: date ? new Date(date + "T12:00:00+01:00").toISOString() : null });
      setEvent(result.event); setEditing(false); setNotice("Dados guardados.");
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }
  const uploaded = assets.filter(a => a.status === "uploaded");
  const dateValue = event.starts_at ? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(event.starts_at)) : "";
  return <div className="studio-content">
    <Link className="back-link" href="/photographer/eventos">← Voltar aos eventos</Link>
    <header className="studio-heading workspace-heading"><div><span className={`status-badge ${event.status}`}>{statusNames[event.status]}</span><h1>{event.title}</h1><p>{eventDate(event.starts_at)}{event.description ? ` · ${event.description}` : ""}</p></div>
      <div className="form-actions"><button className="studio-secondary" onClick={() => setEditing(!editing)}>{editing ? "Cancelar edição" : "Editar dados"}</button>
        {event.status === "published" ? <ShareLinkButton publicId={event.public_id}/> :
          <button className="studio-primary" disabled={busy || (!enabled && !publicGallery) || !assetTotal} onClick={() => updateStatus("published")}>Publicar evento</button>}</div>
    </header>
    {error && <p className="studio-alert state-error" role="alert">{error} <Link className="text-link" href="/login">Iniciar sessão</Link></p>}
    {notice && <p className="studio-alert" role="status">{notice}</p>}
    {editing && <form className="studio-form studio-panel" onSubmit={saveDetails}>
      <h2>Editar evento</h2><label>Nome<input name="title" defaultValue={event.title} maxLength={160} required /></label>
      <label>Data<input name="date" type="date" defaultValue={dateValue} /></label>
      <label>Descrição<textarea name="description" defaultValue={event.description} rows={3} maxLength={5000}/></label>
      <button className="studio-primary" disabled={busy}>Guardar alterações</button>
    </form>}
    <div className="workspace-tabs" role="tablist" aria-label="Gestão do evento">
      <button role="tab" aria-selected={tab === "photos"} onClick={() => setTab("photos")}>Fotografias <span>{assetTotal}</span></button>
      <button role="tab" aria-selected={tab === "settings"} onClick={() => setTab("settings")}>Indexação e publicação</button>
    </div>
    {tab === "photos" ? <section>
      <BulkUpload eventId={event.public_id} onUploaded={refresh}/>
      <div className="section-top" id="event-photos" tabIndex={-1}><div><h2>Fotografias do evento</h2><p>{assetTotal} carregadas</p></div></div>
      {uploaded.length ? <div className="studio-photos">{uploaded.map(a => <article key={a.public_id}>
        {/* Signed private URLs are refreshed periodically. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.preview_url!} alt="Fotografia do evento" loading="lazy"/>
        <span>{a.job_status ? jobNames[a.job_status] : "Carregada"}</span>
      </article>)}</div> : <div className="studio-empty">As fotografias carregadas vão aparecer aqui.</div>}
      {(offset > 0 || offset + 60 < assetTotal) && <div className="form-actions">
        <button className="studio-secondary" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 60))}>Anterior</button>
        <span>{Math.floor(offset / 60) + 1} / {Math.max(1, Math.ceil(assetTotal / 60))}</span>
        <button className="studio-secondary" disabled={offset + 60 >= assetTotal} onClick={() => setOffset(offset + 60)}>Próxima</button>
      </div>}
      {!publicGallery && !enabled && <p className="workspace-hint">Configure a publicação ou a pesquisa por selfie em <button className="inline-button" onClick={() => setTab("settings")}>Indexação e publicação</button>.</p>}
    </section> : <section className="studio-panel studio-form">
      <h2>Pesquisa por selfie</h2>
      <p>A indexação facial requer autorização para todas as pessoas que possam aparecer nas fotografias e um aviso adequado ao evento.</p>
      {enabled ? <><p className="status-badge published">Activa · {version}</p><button className="studio-secondary" disabled={busy} onClick={() => configureFace(false)}>Desactivar indexação</button></> :
        <><label className="authorization-check"><input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)}/> Confirmo que o organizador obteve a autorização para o processamento facial de todas as pessoas fotografadas e apresentou o aviso do evento.</label>
        <button className="studio-primary" disabled={!approved || busy} onClick={() => configureFace(true)}>Activar indexação</button></>}
      <hr/><h2>Galeria pública</h2>
      <p>Quando activada e publicada, qualquer pessoa com o link pode ver todas as fotografias carregadas, incluindo as que forem adicionadas depois.</p>
      {publicGallery ? <><p className="status-badge published">Galeria pública activa</p><button className="studio-secondary" disabled={busy} onClick={() => configurePublicGallery(false)}>Desactivar galeria pública</button></> :
        <><label className="authorization-check"><input type="checkbox" checked={publicApproved} onChange={e => setPublicApproved(e.target.checked)}/> Confirmo que tenho autorização para disponibilizar publicamente todas as fotografias deste evento.</label>
          <button className="studio-primary" disabled={!publicApproved || busy} onClick={() => configurePublicGallery(true)}>Activar galeria pública</button></>}
      <hr/><h2>Publicação</h2><p>Carregue fotografias e active a galeria pública ou a indexação autorizada para disponibilizar o evento.</p>
      {event.status === "published" ? <div className="form-actions"><ShareLinkButton publicId={event.public_id} label="Copiar link do evento"/><button className="studio-secondary" disabled={busy} onClick={() => updateStatus("draft")}>Voltar a rascunho</button></div> :
        <button className="studio-primary" disabled={busy || (!enabled && !publicGallery) || !assetTotal} onClick={() => updateStatus("published")}>Publicar evento</button>}
    </section>}
  </div>;
}
