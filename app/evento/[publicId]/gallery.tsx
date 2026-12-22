"use client";
import { useEffect, useState } from "react";

type Match = { asset_id: string };
export default function Gallery({ publicId }: { publicId: string }) {
  const [notice, setNotice] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [session, setSession] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!session || !matches?.length) return;
    let active = true;
    Promise.all(matches.map(async ({ asset_id }) => {
      const response = await fetch(`/api/public/events/${publicId}/assets/${asset_id}/download?session=${encodeURIComponent(session)}`, { cache: "no-store" });
      if (!response.ok) return null;
      const body = await response.json() as { url?: string };
      return body.url ? [asset_id, body.url] as const : null;
    })).then((entries) => { if (active) setUrls(Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => entry !== null))); }).catch(() => { if (active) setError("Não foi possível carregar as fotografias."); });
    return () => { active = false; };
  }, [matches, publicId, session]);
  async function loadNotice() {
    setError("");
    try { const response = await fetch(`/api/public/events/${publicId}/search`, { cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body.error); setNotice(body.text); }
    catch { setError("Não foi possível carregar o aviso de privacidade. Tente novamente."); }
  }
  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMatches(null);
    try {
      const form = new FormData(event.currentTarget); form.set("consent", "true"); form.set("consent_version", "selfie-search-v1");
      const response = await fetch(`/api/public/events/${publicId}/search`, { method: "POST", body: form, cache: "no-store" }); const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Pesquisa indisponível.");
      setMatches(body.results ?? []); setSession(body.search_session_id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "A pesquisa falhou. Tente novamente."); }
    finally { setBusy(false); }
  }
  async function download(assetId: string) {
    const response = await fetch(`/api/public/events/${publicId}/assets/${assetId}/download?session=${encodeURIComponent(session)}`, { cache: "no-store" });
    if (!response.ok) { setError("A sessão expirou. Pesquise novamente para descarregar as fotografias."); return; }
    const { url } = await response.json(); window.location.assign(url);
  }
  return <section className="gallery-search" aria-labelledby="search-title">
    <h2 id="search-title">Encontre as suas fotografias</h2><p className="hero-description">Escolha uma selfie nítida. A pesquisa é temporária e não cria uma conta.</p>
    {!notice ? <button className="button button-primary" onClick={loadNotice}>Começar pesquisa</button> : <form onSubmit={search} className="consent-form">
      <p className="consent-notice">{notice}</p><label className="consent-check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required/>Li o aviso e autorizo esta pesquisa temporária.</label>
      <label className="file-label">Escolha uma selfie<input type="file" name="selfie" accept="image/jpeg,image/png,image/webp,image/gif" required/></label>
      <button className="button button-primary" disabled={!consent || busy}>{busy ? "A procurar…" : "Encontrar fotografias"}</button>
    </form>}
    {busy && <p role="status" aria-live="polite">A procurar as suas fotografias. Aguarde um momento…</p>}
    {error && <p role="alert" className="state-error">{error}</p>}
    {matches && matches.length === 0 && <p role="status" className="empty-state">Não encontrámos fotografias. Experimente uma selfie com o rosto bem iluminado.</p>}
    {matches && matches.length > 0 && <><p role="status">Encontrámos {matches.length} {matches.length === 1 ? "fotografia" : "fotografias"}. Disponíveis durante 15 minutos.</p><div className="asset-grid">{matches.map((item) => <article className="asset-card" key={item.asset_id}>{urls[item.asset_id] ? <img className="asset-preview" src={urls[item.asset_id]} alt="Fotografia encontrada na pesquisa"/> : <div className="asset-placeholder" aria-label="A carregar fotografia">A carregar…</div>}<button className="button button-primary" onClick={() => download(item.asset_id)} aria-label={`Descarregar fotografia ${item.asset_id}`}>Descarregar</button></article>)}</div></>}
  </section>;
}
