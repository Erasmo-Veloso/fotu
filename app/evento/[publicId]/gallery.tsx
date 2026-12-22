"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import { RequestGeneration } from "@/lib/search/request-generation";
import { cancelSearchRequest } from "@/lib/search/cancel-request";

type Match = { asset_id: string };
export default function Gallery({ publicId }: { publicId: string }) {
  const [notice, setNotice] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [session, setSession] = useState("");
  const activeSessionRef = useRef("");
  const searchGeneration = useRef(new RequestGeneration());
  const searchAbort = useRef<AbortController | null>(null);
  const searchRequestId = useRef("");
  const pendingRevocationId = useRef("");
  const [revocation, setRevocation] = useState<"idle" | "pending" | "failed" | "confirmed">("idle");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const [imageLoading, setImageLoading] = useState<Record<string, boolean>>({});
  const [downloadErrors, setDownloadErrors] = useState<Record<string, boolean>>({});
  async function loadImage(assetId: string, activeSession = session) {
    setImageLoading((state) => ({ ...state, [assetId]: true })); setImageErrors((state) => ({ ...state, [assetId]: false }));
    try {
      const response = await fetch(`/api/public/events/${publicId}/assets/${assetId}/download`, { headers: { Authorization: `Bearer ${activeSession}` }, cache: "no-store" });
      if (!response.ok) throw new Error("expired");
      const body = await response.json() as { url?: string };
      if (!body.url) throw new Error("missing url");
      if (activeSessionRef.current !== activeSession) return;
      setUrls((state) => ({ ...state, [assetId]: body.url! }));
    } catch { setImageErrors((state) => ({ ...state, [assetId]: true })); }
    finally { setImageLoading((state) => ({ ...state, [assetId]: false })); }
  }
  async function revokeRequest(requestId: string) {
    pendingRevocationId.current = requestId;
    setRevocation("pending");
    try {
      await cancelSearchRequest(publicId, requestId);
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
    activeSessionRef.current = ""; searchRequestId.current = ""; setConsent(false); setMatches(null); setSession(""); setUrls({}); setImageErrors({}); setDownloadErrors({}); setError("");
    if (activeRequestId) void revokeRequest(activeRequestId);
  }
  async function loadNotice() {
    setError("");
    try { const response = await fetch(`/api/public/events/${publicId}/search`, { cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body.error); setNotice(body.text); }
    catch { setError("Não foi possível carregar o aviso de privacidade. Tente novamente."); }
  }
  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); searchAbort.current?.abort();
    setRevocation("idle");
    const generation = searchGeneration.current.begin();
    const controller = new AbortController(); searchAbort.current = controller;
    const requestId = crypto.randomUUID(); searchRequestId.current = requestId;
    setBusy(true); setError(""); setMatches(null); setDownloadErrors({});
    try {
      const form = new FormData(event.currentTarget); form.set("consent", "true"); form.set("consent_version", "selfie-search-v1"); form.set("request_id", requestId);
      setMatches(null); setSession(""); setUrls({});
      const response = await fetch(`/api/public/events/${publicId}/search`, { method: "POST", body: form, cache: "no-store", signal: controller.signal });
      const body = await response.json();
      if (!searchGeneration.current.isCurrent(generation)) return;
      if (!response.ok) throw new Error(body.error ?? "Pesquisa indisponível.");
      activeSessionRef.current = body.search_session_id; setMatches(body.results ?? []); setSession(body.search_session_id);
      for (const match of (body.results ?? []) as Match[]) void loadImage(match.asset_id, body.search_session_id);
    } catch (reason) {
      if (searchGeneration.current.isCurrent(generation) && !(reason instanceof DOMException && reason.name === "AbortError")) setError(reason instanceof Error ? reason.message : "A pesquisa falhou. Tente novamente.");
    } finally { if (searchGeneration.current.isCurrent(generation)) { setBusy(false); searchAbort.current = null; } }
  }
  async function download(assetId: string) {
    setDownloadErrors((state) => ({ ...state, [assetId]: false }));
    try {
      const response = await fetch(`/api/public/events/${publicId}/assets/${assetId}/download`, { headers: { Authorization: `Bearer ${session}` }, cache: "no-store" });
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
  return <section className="gallery-search" aria-labelledby="search-title">
    <h2 id="search-title">Encontre as suas fotografias</h2><p className="hero-description">Escolha uma selfie nítida. A pesquisa é temporária e não cria uma conta.</p>
    {!notice ? <button className="button button-primary" onClick={loadNotice}>Começar pesquisa</button> : <form onSubmit={search} className="consent-form">
      <p className="consent-notice">{notice}</p><label className="consent-check"><input type="checkbox" checked={consent} onChange={(e) => e.target.checked ? setConsent(true) : clearSearch()} required/>Li o aviso e autorizo esta pesquisa temporária.</label>
      <label className="file-label">Escolha uma selfie<input type="file" name="selfie" accept="image/jpeg,image/png,image/webp,image/gif" required/></label>
      <button className="button button-primary" disabled={!consent || busy || revocation === "pending" || revocation === "failed"}>{busy ? "A procurar…" : "Encontrar fotografias"}</button>
    </form>}
    {busy && <p role="status" aria-live="polite">A procurar as suas fotografias. Aguarde um momento…</p>}
    {revocation === "pending" && <p role="status" aria-live="polite">A confirmar a retirada do consentimento no servidor…</p>}
    {revocation === "failed" && <p role="alert" className="state-error">Não foi possível confirmar a retirada. A revogação continua pendente. <button onClick={retryRevocation}>Tentar revogar novamente</button></p>}
    {revocation === "confirmed" && <p role="status">Pesquisa cancelada e consentimento retirado.</p>}
    {error && <p role="alert" className="state-error">{error}</p>}
    {matches && matches.length === 0 && <p role="status" className="empty-state">Não encontrámos fotografias. Experimente uma selfie com o rosto bem iluminado.</p>}
    {matches && matches.length > 0 && <><p role="status">Encontrámos {matches.length} {matches.length === 1 ? "fotografia" : "fotografias"}. Disponíveis durante 15 minutos.</p><button className="button" onClick={clearSearch}>Limpar pesquisa e retirar consentimento</button><div className="asset-grid">{matches.map((item) => <article className="asset-card" key={item.asset_id}>{urls[item.asset_id] ? <Image className="asset-preview" src={urls[item.asset_id]} alt="Fotografia encontrada na pesquisa" width={640} height={480} unoptimized/> : imageErrors[item.asset_id] ? <div role="alert">Não foi possível carregar esta fotografia. <button onClick={() => loadImage(item.asset_id)}>Tentar novamente</button></div> : <div className="asset-placeholder" role="status">{imageLoading[item.asset_id] ? "A carregar…" : <button onClick={() => loadImage(item.asset_id)}>Carregar fotografia</button>}</div>}{downloadErrors[item.asset_id] && <p role="alert">Falha no descarregamento. <button onClick={() => download(item.asset_id)}>Tentar novamente</button></p>}<button className="button button-primary" onClick={() => download(item.asset_id)} aria-label={`Descarregar fotografia ${item.asset_id}`}>Descarregar</button></article>)}</div></>}
  </section>;
}
