"use client";

import Script from "next/script";
import { useRef, useState, type FormEvent } from "react";
import { driveFolderId, driveFolderResourceKey, driveFolderAccessProblem } from "@/lib/uploads/drive";
import { MAX_PHOTO_BYTES } from "@/lib/uploads/limits";
import { imageTypeForName } from "@/lib/uploads/formats";

type TokenResponse = { access_token?: string; error?: string };
type TokenClient = { requestAccessToken: (options?: { prompt: string }) => void };
type GoogleWindow = Window & { google?: { accounts: { oauth2: {
  initTokenClient: (options: { client_id: string; scope: string; callback: (response: TokenResponse) => void; error_callback: () => void }) => TokenClient;
} } } };
type DriveFile = { id: string; name: string; mimeType: string; size?: string; capabilities?: { canDownload?: boolean } };
export type UploadResult = { completed: number; failed: number; existing: number };
type SkipReason = "format" | "size" | "permission";
type ImportSummary = UploadResult & { skipped: Record<SkipReason, number> };
const skipLabels: Record<SkipReason, string> = {
  format: "Formato não suportado",
  size: "Tamanho indisponível, vazio ou acima de 50 MiB",
  permission: "Transferência não autorizada pelo Drive",
};
const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const folderType = "application/vnd.google-apps.folder";

class FolderAccessError extends Error {
  constructor(readonly kind: "unavailable" | "expired") {
    super(kind === "expired" ? "A autorização expirou. Volte a ligar a conta Google." :
      "A conta Google ligada não consegue abrir esta pasta, ou a pasta já não existe.");
  }
}

function authorize(selectAccount = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const oauth = (window as GoogleWindow).google?.accounts.oauth2;
    if (!clientId || !oauth) { reject(new Error("A ligação ao Google ainda não está disponível.")); return; }
    const client = oauth.initTokenClient({
      client_id: clientId, scope: "https://www.googleapis.com/auth/drive.readonly",
      callback: response => response.access_token ? resolve(response.access_token) : reject(new Error("A autorização do Google foi recusada.")),
      error_callback: () => reject(new Error("A janela de autorização foi fechada ou bloqueada.")),
    });
    client.requestAccessToken(selectAccount ? { prompt: "select_account" } : undefined);
  });
}

async function driveFetch(url: URL, token: string, resourceKey?: string) {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`,
    ...(resourceKey ? { "X-Goog-Drive-Resource-Keys": resourceKey } : {}) } });
  if (response.status === 401) throw new Error("A autorização expirou. Ligue novamente ao Google e repita a importação.");
  if (!response.ok) throw new Error("O Google Drive recusou o pedido. Verifique o acesso à pasta.");
  return response;
}

async function validateFolder(id: string, token: string, resourceKey?: string) {
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`);
  url.searchParams.set("fields", "id,mimeType,trashed,capabilities(canListChildren)");
  url.searchParams.set("supportsAllDrives", "true");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`,
    ...(resourceKey ? { "X-Goog-Drive-Resource-Keys": resourceKey } : {}) } });
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: { errors?: { reason?: string }[] } } | null;
    const problem = driveFolderAccessProblem(response.status, data?.error?.errors?.[0]?.reason);
    if (problem) throw new FolderAccessError(problem);
    throw new Error("Não foi possível verificar a pasta no Google Drive. Tente novamente.");
  }
  const folder = await response.json() as { mimeType?: string; trashed?: boolean; capabilities?: { canListChildren?: boolean } };
  if (folder.mimeType !== folderType || folder.trashed || folder.capabilities?.canListChildren === false) {
    throw new FolderAccessError("unavailable");
  }
}

export default function DriveImport({ eventId, disabled, onBusy, onBatch }: {
  eventId: string; disabled: boolean; onBusy: (busy: boolean) => void;
  onBatch: (files: File[], sourceIds: string[]) => Promise<UploadResult>;
}) {
  const [ready, setReady] = useState(false);
  const [folder, setFolder] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [accessProblem, setAccessProblem] = useState<"unavailable" | "expired" | null>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  if (!clientId) return <div className="drive-import-panel"><h3>Importar do Google Drive</h3><p>O administrador ainda precisa de configurar a ligação ao Google.</p></div>;
  async function start(selectAccount = false) {
    const id = driveFolderId(folder);
    if (!id) { setError("Introduza uma ligação válida de uma pasta do Google Drive."); return; }
    setError(""); setAccessProblem(null); setProgress("A aguardar autorização do Google…"); setBusy(true); onBusy(true);
    try {
      const token = await authorize(selectAccount);
      const key = driveFolderResourceKey(folder);
      const resourceKey = key ? `${id}/${key}` : undefined;
      setProgress("A verificar o acesso à pasta…");
      await validateFolder(id, token, resourceKey);
      const folders = [id];
      const visited = new Set<string>();
      const result: ImportSummary = { completed: 0, failed: 0, existing: 0, skipped: { format: 0, size: 0, permission: 0 } };
      while (folders.length) {
        const current = folders.shift()!;
        if (visited.has(current)) continue;
        visited.add(current);
        let pageToken = "";
        do {
          const url = new URL("https://www.googleapis.com/drive/v3/files");
          url.searchParams.set("q", `'${current}' in parents and trashed = false`);
          url.searchParams.set("fields", "nextPageToken,files(id,name,mimeType,size,capabilities(canDownload))");
          url.searchParams.set("pageSize", "20");
          url.searchParams.set("supportsAllDrives", "true");
          url.searchParams.set("includeItemsFromAllDrives", "true");
          if (pageToken) url.searchParams.set("pageToken", pageToken);
          const page = await (await driveFetch(url, token, current === id ? resourceKey : undefined)).json() as { files?: DriveFile[]; nextPageToken?: string };
          const candidates: DriveFile[] = [];
          for (const file of page.files ?? []) {
            if (file.mimeType === folderType) { folders.push(file.id); continue; }
            if (!imageTypeForName(file.name)) { result.skipped.format++; continue; }
            if (!file.size || !Number.isFinite(Number(file.size)) || Number(file.size) <= 0 || Number(file.size) > MAX_PHOTO_BYTES) { result.skipped.size++; continue; }
            if (file.capabilities?.canDownload === false) { result.skipped.permission++; continue; }
            candidates.push(file);
          }
          let newFiles = candidates;
          if (candidates.length) {
            const check = await fetch(`/api/events/${eventId}/assets/drive-existing`, {
              method: "POST", headers: { "content-type": "application/json" },
              body: JSON.stringify({ source_ids: candidates.map(file => file.id) }),
            });
            if (!check.ok) throw new Error("Não foi possível verificar as fotografias existentes neste evento.");
            const data = await check.json() as { existing_ids: string[] };
            const existing = new Set(data.existing_ids);
            result.existing += candidates.filter(file => existing.has(file.id)).length;
            newFiles = candidates.filter(file => !existing.has(file.id));
          }
          setProgress(`${result.completed} novas · ${result.existing} já existentes. A verificar a pasta…`);
          // Download only new files and keep browser memory bounded.
          for (let index = 0; index < newFiles.length; index += 3) {
            const batch = newFiles.slice(index, index + 3);
            const files = await Promise.all(batch.map(async file => {
              const media = new URL(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}`);
              media.searchParams.set("alt", "media"); media.searchParams.set("supportsAllDrives", "true");
              const blob = await (await driveFetch(media, token)).blob();
              if (!blob.size || blob.size > MAX_PHOTO_BYTES) throw new Error("O tamanho de uma fotografia excede o limite.");
              const name = file.name.replace(/[\\/]/g, "_");
              const extension = name.slice(name.lastIndexOf("."));
              const base = name.slice(0, -extension.length) || file.id;
              return new File([blob], `${base.slice(0, 240)}${extension}`, { type: imageTypeForName(name)! });
            }));
            const uploaded = await onBatch(files, batch.map(file => file.id));
            result.completed += uploaded.completed;
            result.failed += uploaded.failed;
            result.existing += uploaded.existing;
            setProgress(`${result.completed} novas · ${result.existing} já existentes${result.failed ? ` · ${result.failed} com falha` : ""}. A verificar a pasta…`);
          }
          pageToken = page.nextPageToken ?? "";
        } while (pageToken);
      }
      setSummary(result);
      setProgress("");
    } catch (reason) {
      setProgress("");
      if (reason instanceof FolderAccessError) setAccessProblem(reason.kind);
      setError(reason instanceof Error ? reason.message : "A importação falhou. Pode repetir a ligação à pasta.");
    } finally { setBusy(false); onBusy(false); }
  }
  const skipped = summary ? Object.values(summary.skipped).reduce((total, count) => total + count, 0) : 0;
  function reset() {
    setSummary(null); setFolder(""); setError(""); setProgress(""); setAccessProblem(null);
  }
  function viewPhotos() {
    const gallery = document.getElementById("event-photos");
    gallery?.scrollIntoView({ behavior: "auto", block: "start" });
    gallery?.focus({ preventScroll: true });
  }
  return <section className="drive-import-panel">
    <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onReady={() => setReady(true)} onError={() => setError("Não foi possível carregar a ligação ao Google.")}/>
    {summary ? <div className="import-result">
      <div role="status" className="import-result-heading"><span className="import-result-icon" aria-hidden="true">{summary.failed ? "!" : "✓"}</span>
        <div><h3>{summary.failed ? "Importação terminada com falhas" : summary.completed || summary.existing ? "Importação concluída" : "Nenhuma fotografia importada"}</h3>
          <p>{summary.completed} fotografias novas · {summary.existing} já existentes{summary.failed ? ` · ${summary.failed} com falha` : ""}.</p></div>
      </div>
      {skipped > 0 && <details className="import-skip-details"><summary>{skipped} ficheiros ignorados · Ver motivos</summary>
        <ul>{(Object.keys(skipLabels) as SkipReason[]).filter(reason => summary.skipped[reason] > 0)
          .map(reason => <li key={reason}>{skipLabels[reason]} · {summary.skipped[reason]}</li>)}</ul>
      </details>}
      {summary.failed > 0 && <p>Consulte a fila de carregamento abaixo para repetir os ficheiros com falha.</p>}
      <div className="form-actions">
        <button type="button" className="studio-primary" onClick={viewPhotos}>Ver fotografias</button>
        <button type="button" className="studio-secondary" onClick={reset}>Importar mais</button>
      </div>
    </div> : <>
    <h3>Importar do Google Drive</h3>
    <p>Cole a ligação de uma pasta do Drive. As fotografias das subpastas também serão importadas.</p>
    <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void start(); }} className="drive-import-form">
      <label>Ligação da pasta<input ref={folderInput} type="url" value={folder} onChange={e => {
        setFolder(e.target.value); setError(""); setAccessProblem(null);
      }} placeholder="https://drive.google.com/drive/folders/…" required disabled={busy}/></label>
      <button className="studio-primary" disabled={!ready || disabled || busy}>{busy ? "A importar…" : "Autorizar e importar"}</button>
    </form>
    <small className="drive-permission-note">A Google vai pedir acesso de leitura ao Drive. Mantenha esta página aberta durante a importação.</small>
    {progress && <p role="status">{progress}</p>}
    {error && <div className="drive-error">
      <p role="alert" className="state-error">{error}</p>
      {accessProblem && <>
        <p>Se necessário, peça ao proprietário para partilhar a pasta com a sua conta Google.</p>
        <div className="form-actions">
          <button type="button" className="studio-primary" disabled={busy} onClick={() => void start(true)}>Trocar conta Google</button>
          <button type="button" className="studio-secondary" disabled={busy} onClick={() => void start()}>Tentar novamente</button>
          <button type="button" className="studio-secondary" disabled={busy} onClick={() => { setError(""); setAccessProblem(null); folderInput.current?.focus(); }}>Alterar ligação</button>
        </div>
      </>}
    </div>}
    </>}
  </section>;
}
