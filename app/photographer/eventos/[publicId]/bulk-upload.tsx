"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { pendingUploads, removeUpload, saveUploads, type LocalUpload } from "@/lib/uploads/local-queue";
import { MAX_PHOTO_BYTES } from "@/lib/uploads/limits";
import { imageTypeForName } from "@/lib/uploads/formats";
import { StudioIcon } from "../../studio-shell";
import DriveImport, { type UploadResult } from "./drive-import";
import ImportSources, { type ImportSource } from "./import-sources";

const labels = { waiting: "Em espera", uploading: "A carregar", done: "Carregado", failed: "Falhou" };
const errorText = (error: unknown) => error instanceof Error ? error.message : "Não foi possível carregar o ficheiro.";
class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
async function request<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, { method: "POST", ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
  const data = await response.json();
  if (!response.ok) throw new RequestError(data.error || "O pedido falhou.", response.status);
  return data as T;
}

export default function BulkUpload({ eventId, onUploaded }: { eventId: string; onUploaded: () => Promise<void> }) {
  const [items, setItems] = useState<LocalUpload[]>([]);
  const [running, setRunning] = useState(false);
  const [driveRunning, setDriveRunning] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [source, setSource] = useState<ImportSource>("computer");
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const lastRefresh = useRef(0);
  const base = `/api/events/${eventId}/assets`;
  useEffect(() => {
    let live = true;
    pendingUploads(eventId).then(saved => { if (live) setItems(saved); })
      .catch(() => { if (live) setError("O armazenamento local está indisponível. Verifique as permissões do navegador."); });
    return () => { live = false; };
  }, [eventId]);
  function update(item: LocalUpload) {
    setItems(old => old.map(entry => entry.id === item.id ? { ...item } : entry));
  }
  async function upload(item: LocalUpload): Promise<"new" | "existing"> {
    const contentType = imageTypeForName(item.file.name);
    if (!contentType || !item.file.size || item.file.size > MAX_PHOTO_BYTES) throw new Error("Use uma imagem suportada até 50 MiB.");
    let signed: { status?: string; asset_id?: string; upload_url?: string; fields?: Record<string, string> };
    if (item.assetId) {
      try { signed = await request(`${base}/${item.assetId}/upload-url`); }
      catch (error) {
        if (error instanceof RequestError && error.status === 409) {
          item.assetId = undefined;
          await saveUploads([item]);
        }
        throw error;
      }
    } else {
      signed = await request(item.sourceId ? `${base}/drive-upload-url` : `${base}/upload-url`, {
        filename: item.file.name, content_type: contentType, size_bytes: item.file.size,
        ...(item.sourceId ? { source_id: item.sourceId } : {}),
      });
      if (!signed.asset_id) throw new Error("Não foi possível preparar o carregamento.");
      item.assetId = signed.asset_id;
      await saveUploads([item]);
    }
    if (signed.status === "uploaded") return "existing";
    if (!signed.upload_url || !signed.fields) throw new Error("Endereço de carregamento inválido.");
    const form = new FormData();
    Object.entries(signed.fields).forEach(([key, value]) => form.append(key, value));
    form.append("file", item.file);
    const response = await fetch(signed.upload_url, { method: "POST", body: form });
    if (!response.ok) throw new Error("O armazenamento recusou o ficheiro.");
    await request(`${base}/${item.assetId}/complete`);
    return "new";
  }
  async function run(selected: LocalUpload[]): Promise<UploadResult> {
    const result: UploadResult = { completed: 0, failed: 0, existing: 0 };
    if (active.current || !selected.length) return result;
    active.current = true; setRunning(true); setError("");
    const work = async () => {
      let cursor = 0;
      const consume = async () => {
        while (cursor < selected.length) {
          const item = { ...selected[cursor++], state: "uploading" as const, error: undefined };
          update(item);
          try {
            await saveUploads([item]);
            let failure: unknown;
            let outcome: "new" | "existing" = "new";
            for (let attempt = 0; attempt < 3; attempt++) {
              try { outcome = await upload(item); failure = undefined; break; }
              catch (err) {
                failure = err;
                if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt));
              }
            }
            if (failure) throw failure;
            update({ ...item, state: "done" });
            if (outcome === "existing") result.existing++;
            else result.completed++;
            await removeUpload(item.id).catch(() => setError("Não foi possível limpar o ficheiro local concluído."));
          } catch (err) {
            result.failed++;
            const failed: LocalUpload = { ...item, state: "failed", error: errorText(err) };
            update(failed);
            await saveUploads([failed]).catch(() => setError("Não foi possível guardar o progresso local."));
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, selected.length) }, consume));
      if (Date.now() - lastRefresh.current > 5000) {
        lastRefresh.current = Date.now();
        await onUploaded().catch(err => setError(errorText(err)));
      }
    };
    try {
      if (navigator.locks) {
        await navigator.locks.request(`fotu-upload-${eventId}`, { ifAvailable: true }, async lock => {
          if (!lock) throw new Error("Já existe um carregamento deste evento noutra página.");
          await work();
        });
      } else await work();
    } catch (err) { setError(errorText(err)); result.failed = selected.length - result.completed - result.existing; }
    finally { active.current = false; setRunning(false); }
    return result;
  }
  async function add(files: FileList | File[], sourceIds?: string[]): Promise<UploadResult> {
    if (active.current) throw new Error("Aguarde pelo carregamento em curso.");
    if (!files.length) return { completed: 0, failed: 0, existing: 0 };
    const next: LocalUpload[] = Array.from(files, (file, index) => ({ id: crypto.randomUUID(), eventId, file, sourceId: sourceIds?.[index], state: "waiting" }));
    try {
      await saveUploads(next);
      setItems(old => [...next, ...old]);
      return await run(next);
    } catch {
      const message = "Não foi possível guardar os ficheiros no navegador. Verifique o espaço disponível.";
      setError(message);
      throw new Error(message);
    }
  }
  function select(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) void add(event.target.files).catch(() => {});
    event.target.value = "";
  }
  const visibleItems = items.filter(item => !item.sourceId || (item.state !== "done" && !driveRunning));
  const pending = visibleItems.filter(item => item.state === "waiting" || item.state === "failed" || item.state === "uploading");
  const done = visibleItems.filter(item => item.state === "done").length;
  const failed = visibleItems.filter(item => item.state === "failed").length;
  return <>
    <section className="import-panel" aria-labelledby="import-heading">
      <div className="import-panel-heading"><div><h2 id="import-heading">Importar fotografias</h2>
        <p>Escolha de onde vêm as fotografias deste evento.</p></div></div>
      <ImportSources selected={source} onSelect={setSource} disabled={running || driveRunning}/>
    {source === "computer" ? <div className={`upload-zone ${dragging ? "dragging" : ""}`}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); if (!driveRunning) void add(e.dataTransfer.files).catch(() => {}); }}>
      <span className="upload-icon"><StudioIcon name="upload" size={25}/></span>
      <h3>Carregar do computador</h3>
      <p>Arraste fotografias para aqui ou seleccione uma pasta do computador.</p>
      <input ref={filesInput} type="file" accept=".jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.dng,.cr2,.cr3,.nef,.arw" multiple hidden onChange={select}/>
      <input ref={folderInput} type="file" multiple hidden {...{ webkitdirectory: "" }} onChange={select}/>
      <div className="form-actions">
        <button className="studio-primary" disabled={running || driveRunning} onClick={() => folderInput.current?.click()}>Seleccionar pasta</button>
        <button className="studio-secondary" disabled={running || driveRunning} onClick={() => filesInput.current?.click()}>Seleccionar ficheiros</button>
      </div>
      <small>JPG, PNG, WebP, GIF, HEIC, HEIF, DNG, CR2, CR3, NEF ou ARW · até 50 MiB por fotografia</small>
      <small>Os ficheiros pendentes são guardados neste navegador para retomar a fila.</small>
    </div> : <DriveImport eventId={eventId} disabled={running} onBusy={busy => {
      setDriveRunning(busy);
      if (!busy) void onUploaded().catch(err => setError(errorText(err)));
    }} onBatch={add}/>}
    </section>
    {error && <p role="alert" className="state-error">{error}</p>}
    {visibleItems.length > 0 && <div className="bulk-progress">
      <p role="status">{done} de {visibleItems.length} carregadas{failed ? ` · ${failed} com falha` : ""}{running ? " · A carregar…" : ""}</p>
      <progress value={done} max={visibleItems.length} aria-label="Progresso do carregamento"/>
      {!running && !driveRunning && pending.length > 0 && <button className="studio-secondary" onClick={() => void run(pending)}>Retomar / repetir pendentes</button>}
      <details><summary>Ver detalhes dos ficheiros</summary>
        <div className="upload-list">{visibleItems.slice(0, 100).map(item => <div key={item.id}><span>{item.file.name}<small>{item.error}</small></span><span>{labels[item.state]}</span></div>)}</div>
        {visibleItems.length > 100 && <p>São apresentados os primeiros 100 ficheiros.</p>}
      </details>
      <small>Os ficheiros pendentes ficam neste navegador para permitir retomar o carregamento.</small>
    </div>}
  </>;
}
