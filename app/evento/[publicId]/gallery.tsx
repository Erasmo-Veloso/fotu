"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import PhotoCollection from "../photo-collection";
import { RequestGeneration } from "@/lib/search/request-generation";
import { cancelSearchRequest } from "@/lib/search/cancel-request";

type Match = { asset_id: string };
function CameraScan({ scanning = false }: { scanning?: boolean }) {
  return <span className={`camera-scan${scanning ? " is-scanning" : ""}`} aria-hidden="true">
    <svg viewBox="0 0 48 48" fill="none">
      <path d="M7 15a4 4 0 0 1 4-4h6l3-5h8l3 5h6a4 4 0 0 1 4 4v22a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V15Z" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/>
      <circle cx="24" cy="25" r="8" stroke="currentColor" strokeWidth="2.5"/>
    </svg><span className="scan-line"/>
  </span>;
}
export default function Gallery({ publicId, preview = false, galleryAvailable = false }: { publicId: string; preview?: boolean; galleryAvailable?: boolean }) {
  const searchUrl = preview ? "/api/dev/search-preview" : `/api/public/events/${publicId}/search`;
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selfiePreview, setSelfiePreview] = useState("");
  const previewUrl = useRef("");
  const [noticeLoading, setNoticeLoading] = useState(true);
  const [showShortcut, setShowShortcut] = useState(false);
  const searchSection = useRef<HTMLElement>(null);
  const selfieInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [rateLimited, setRateLimited] = useState(false);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [resultStatus, setResultStatus] = useState<"matches" | "no_results" | "ambiguous" | null>(null);
  const [session, setSession] = useState("");
  const activeSessionRef = useRef("");
  const searchGeneration = useRef(new RequestGeneration());
  const searchAbort = useRef<AbortController | null>(null);
  const searchRequestId = useRef("");
  const pendingRevocationId = useRef("");
  const [revocation, setRevocation] = useState<"idle" | "pending" | "failed" | "confirmed">("idle");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const [downloadErrors, setDownloadErrors] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const update = () => setShowShortcut(Boolean(searchSection.current && searchSection.current.getBoundingClientRect().bottom < 0));
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, []);
  useEffect(() => () => { if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(searchUrl, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("notice");
        const body = await response.json();
        if (!controller.signal.aborted) setNotice(body.text);
      })
      .catch(() => { if (!controller.signal.aborted) setError("Não foi possível carregar o aviso de privacidade."); })
      .finally(() => { if (!controller.signal.aborted) setNoticeLoading(false); });
    return () => controller.abort();
  }, [searchUrl]);
  function updatePreview(file: File | null) {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = file ? URL.createObjectURL(file) : "";
    setSelfiePreview(previewUrl.current);
  }
  function returnToSearch() {
    searchSection.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    (selfieInput.current ?? searchSection.current)?.focus({ preventScroll: true });
  }
  async function loadImage(assetId: string, activeSession = session) {
    setImageErrors((state) => ({ ...state, [assetId]: false }));
    try {
      const response = await fetch(preview ? "/api/dev/search-preview/image" : `/api/public/events/${publicId}/assets/${assetId}/download?preview=1`, { headers: { Authorization: `Bearer ${activeSession}` }, cache: "no-store" });
      if (!response.ok) throw new Error("expired");
      const body = await response.json() as { url?: string };
      if (!body.url) throw new Error("missing url");
      if (activeSessionRef.current !== activeSession) return;
      setUrls((state) => ({ ...state, [assetId]: body.url! }));
    } catch { setImageErrors((state) => ({ ...state, [assetId]: true })); }
  }
  async function revokeRequest(requestId: string) {
    pendingRevocationId.current = requestId;
    setRevocation("pending");
    try {
      if (!preview) await cancelSearchRequest(publicId, requestId);
      if (pendingRevocationId.current === requestId) {
        pendingRevocationId.current = "";
        setRevocation("confirmed");
      }
    } catch {
      if (pendingRevocationId.current === requestId) setRevocation("failed");
    }
  }
  function retryRevocation() {
    if (pendingRevocationId.current) void revokeRequest(pendingRevocationId.current);
  }
  function clearSearch() {
    const activeRequestId = searchRequestId.current;
    searchGeneration.current.invalidate(); searchAbort.current?.abort(); searchAbort.current = null; setBusy(false);
    activeSessionRef.current = ""; searchRequestId.current = ""; setMatches(null); setResultStatus(null); setSession(""); setUrls({}); setImageErrors({}); setDownloadErrors({}); setError(""); setRateLimited(false);
    if (selfieInput.current) selfieInput.current.value = "";
    updatePreview(null);
    if (activeRequestId) void revokeRequest(activeRequestId);
  }
  async function loadNotice() {
    setError(""); setNoticeLoading(true);
    try { const response = await fetch(searchUrl, { cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body.error); setNotice(body.text); }
    catch { setError("Não foi possível carregar o aviso de privacidade. Tente novamente."); }
    finally { setNoticeLoading(false); }
  }
  async function search(formElement: HTMLFormElement) {
    if (!notice || busy || revocation === "pending" || revocation === "failed") return;
    searchAbort.current?.abort();
    setRevocation("idle");
    const generation = searchGeneration.current.begin();
    const controller = new AbortController(); searchAbort.current = controller;
    const requestId = crypto.randomUUID(); searchRequestId.current = requestId;
    setBusy(true); setError(""); setRateLimited(false); setMatches(null); setResultStatus(null); setDownloadErrors({});
    try {
      const form = new FormData(formElement); form.set("consent", "true"); form.set("consent_version", "selfie-search-v1"); form.set("request_id", requestId);
      setMatches(null); setSession(""); setUrls({});
      const response = await fetch(searchUrl, { method: "POST", body: form, cache: "no-store", signal: controller.signal });
      const body = await response.json();
      if (!searchGeneration.current.isCurrent(generation)) return;
      if (response.status === 429) {
        setRateLimited(true);
        throw new Error("Limite de pesquisas atingido. Tente novamente mais tarde.");
      }
      if (!response.ok) throw new Error(body.error ?? "Pesquisa indisponível.");
      activeSessionRef.current = body.search_session_id; setMatches(body.results ?? []); setResultStatus(body.status); setSession(body.search_session_id);
      for (const match of (body.results ?? []) as Match[]) void loadImage(match.asset_id, body.search_session_id);
    } catch (reason) {
      if (searchGeneration.current.isCurrent(generation) && !(reason instanceof DOMException && reason.name === "AbortError")) setError(reason instanceof Error ? reason.message : "A pesquisa falhou. Tente novamente.");
    } finally { if (searchGeneration.current.isCurrent(generation)) { setBusy(false); searchAbort.current = null; } }
  }
  async function download(assetId: string) {
    setDownloadErrors((state) => ({ ...state, [assetId]: false }));
    try {
      const response = await fetch(preview ? "/api/dev/search-preview/image" : `/api/public/events/${publicId}/assets/${assetId}/download`, { headers: { Authorization: `Bearer ${session}` }, cache: "no-store" });
      if (!response.ok) throw new Error("A sessão expirou ou o descarregamento não está disponível.");
      const body = await response.json() as { url?: string };
      if (!body.url) throw new Error("Não foi possível obter o endereço temporário.");
      setError("");
      window.location.assign(body.url);
    } catch (reason) {
      setDownloadErrors((state) => ({ ...state, [assetId]: true }));
      setError(reason instanceof Error ? reason.message : "Não foi possível iniciar o descarregamento. Tente novamente.");
    }
  }
  return <section ref={searchSection} tabIndex={-1} className="gallery-search" aria-labelledby="search-title">
    <form onSubmit={event => event.preventDefault()}>
    <div className="search-intro">
      <div><h2 id="search-title">Encontre as suas fotografias</h2>
        <p>Ao seleccionar a selfie, autoriza o seu envio e a comparação facial neste evento. Os resultados ficam disponíveis durante 15 minutos.</p>
        {notice && <details className="search-privacy"><summary>Como usamos a selfie</summary><p>{notice}</p></details>}
      </div>
      {notice ? <label className="camera-entry selfie-picker"><CameraScan/><span>{selfiePreview ? "Trocar selfie e autorizar" : "Escolher selfie e autorizar"}</span>
        <input className="visually-hidden" ref={selfieInput} type="file" name="selfie" accept="image/jpeg,image/png,image/webp,image/gif" disabled={busy || revocation === "pending" || revocation === "failed"} required
          onChange={e => { const file = e.target.files?.[0] ?? null; const form = e.target.form; updatePreview(file); if (file && form) void search(form); }}/></label> :
        noticeLoading ? <span role="status">A preparar pesquisa…</span> : <button type="button" className="search-retry-action" onClick={loadNotice}>Tentar novamente</button>}
    </div>
    {selfiePreview && <div className="consent-form">
      {selfiePreview && <div className={`selfie-preview${busy ? " is-scanning" : ""}`}>
        <Image src={selfiePreview} alt="Pré-visualização da selfie seleccionada" width={240} height={180} unoptimized/>
        {busy && <span className="selfie-scan-line" aria-hidden="true"/>}
      </div>}
    </div>}
    </form>
    {busy && <div className="scan-feedback" role="status" aria-live="polite"><CameraScan scanning/><span>A comparar a selfie com as fotografias do evento…</span></div>}
    {revocation === "pending" && <p role="status" aria-live="polite">A confirmar a retirada do consentimento no servidor…</p>}
    {revocation === "failed" && <div role="alert" className="state-error"><p>Não foi possível confirmar a retirada. A revogação continua pendente.</p><button type="button" className="search-retry-action" onClick={retryRevocation}>Tentar revogar novamente</button></div>}
    {revocation === "confirmed" && <p role="status">Pesquisa cancelada e consentimento retirado.</p>}
    {error && <div role="alert" className="state-error"><p>{error}</p>
      {selfiePreview && !busy && !rateLimited && revocation !== "pending" && revocation !== "failed" &&
        <button type="button" className="search-retry-action" onClick={() => { const form = selfieInput.current?.form; if (form) void search(form); }}>Tentar pesquisa novamente</button>}
    </div>}
    {resultStatus === "ambiguous" && <p role="status" className="empty-state">Não foi possível detectar exactamente um rosto. Escolha uma fotografia frontal, bem iluminada, com apenas um rosto visível.</p>}
    {matches && matches.length === 0 && resultStatus !== "ambiguous" && <div role="status" className="search-empty"><p>Não encontrámos correspondências. Pode tentar outra selfie{galleryAvailable ? " ou consultar as fotografias do evento" : ""}.</p>{galleryAvailable && <a className="gallery-browse-link" href="#galeria-publica">Consultar galeria pública</a>}</div>}
    {matches && matches.length > 0 && <><p role="status">Encontrámos {matches.length} {matches.length === 1 ? "fotografia" : "fotografias"}. Disponíveis durante 15 minutos.</p>
      <button type="button" className="search-clear-action" onClick={clearSearch}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
          <path d="M4 10a8 8 0 1 1 2 8M4 5v5h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Limpar pesquisa e retirar consentimento
      </button>
      <PhotoCollection photos={matches.map(item => ({ id: item.asset_id, src: urls[item.asset_id], failed: imageErrors[item.asset_id] }))}
        onRetry={id => void loadImage(id)} onDownload={id => void download(id)} downloadErrors={downloadErrors}/>
    </>}
    {showShortcut && <button className="search-shortcut" onClick={returnToSearch} aria-label="Voltar à pesquisa por selfie" title="Pesquisar com selfie"><CameraScan/></button>}
  </section>;
}
