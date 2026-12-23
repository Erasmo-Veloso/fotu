"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { StudioIcon } from "../studio-shell";

export default function NewEventPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError("");
    const data = new FormData(e.currentTarget);
    const date = String(data.get("date") || "");
    try {
      const response = await fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        title: String(data.get("title")).trim(), description: String(data.get("description") || ""),
        starts_at: date ? new Date(date + "T12:00:00+01:00").toISOString() : null,
      }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível criar o evento.");
      router.push(`/photographer/eventos/${result.event.public_id}`); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível criar o evento."); }
    finally { setBusy(false); }
  }
  return <div className="studio-content narrow-content">
    <Link className="back-link" href="/photographer/eventos">← Voltar aos eventos</Link>
    <header className="studio-heading"><div><h1>Criar evento</h1><p>Comece pelos dados da sessão. Poderá adicionar fotografias a seguir.</p></div></header>
    <form className="studio-form studio-panel" onSubmit={submit}>
      <h2>Dados do evento</h2>
      <label>Nome do evento<input name="title" placeholder="Ex. Casamento Ana e Paulo" maxLength={160} required /></label>
      <label>Data do evento <span className="optional">Opcional</span><input name="date" type="date" /></label>
      <label>Descrição <span className="optional">Opcional</span><textarea name="description" placeholder="Uma breve descrição para os participantes" maxLength={5000} rows={4} /></label>
      {error && <p role="alert" className="state-error">{error}</p>}
      <div className="form-actions"><button className="studio-primary" disabled={busy}>{busy ? "A criar…" : "Criar evento"} <StudioIcon name="arrow" size={18}/></button><Link className="studio-secondary" href="/photographer/eventos">Cancelar</Link></div>
    </form>
  </div>;
}
