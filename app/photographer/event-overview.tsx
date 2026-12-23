"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { EventRecord } from "@/lib/events/handlers";
import { StudioIcon } from "./studio-shell";

export const statusNames = { draft: "Rascunho", published: "Publicado", archived: "Arquivado" };
export function eventDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Luanda" }).format(new Date(value)) : "Sem data";
}

export default function EventOverview({ events, overview = false }: { events: EventRecord[]; overview?: boolean }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const filtered = useMemo(() => events.filter(e => e.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()) && (status === "all" || e.status === status)), [events, query, status]);
  return <div className="studio-content">
    <header className="studio-heading">
      <div><p className="studio-kicker">Fotu Studio</p><h1>{overview ? "Visão geral" : "Os seus eventos"}</h1><p>{overview ? "Organize as suas sessões e entregue fotografias aos participantes." : "Consulte e faça a gestão dos seus eventos."}</p></div>
      <Link className="studio-primary" href="/photographer/novo"><StudioIcon name="plus" /> Criar evento</Link>
    </header>
    {overview && events.length === 0 && <section className="studio-welcome">
      <div className="welcome-copy"><span className="welcome-tag"><StudioIcon name="camera" size={16} /> Para fotógrafos</span>
        <h2>O seu primeiro evento começa aqui.</h2>
        <p>Crie um evento, carregue as fotografias e prepare a galeria para os seus participantes.</p>
        <Link href="/photographer/novo" className="welcome-link">Criar o primeiro evento <StudioIcon name="arrow" size={18} /></Link>
      </div><div className="welcome-image" aria-hidden="true" />
    </section>}
    {overview && events.length > 0 && <section className="studio-stats" aria-label="Resumo dos eventos">
      <div><span>Total de eventos</span><strong>{events.length}</strong></div>
      <div><span>Publicados</span><strong>{events.filter(e => e.status === "published").length}</strong></div>
      <div><span>Rascunhos</span><strong>{events.filter(e => e.status === "draft").length}</strong></div>
    </section>}
    <section className="studio-section">
      <div className="section-top"><div><h2>{overview ? "Eventos recentes" : "Eventos"}</h2><p>{events.length} {events.length === 1 ? "evento" : "eventos"}</p></div>
        {overview && events.length > 0 && <Link className="text-link" href="/photographer/eventos">Ver todos <StudioIcon name="arrow" size={16} /></Link>}
      </div>
      {events.length > 0 && <div className="event-filters"><label className="search-field"><StudioIcon name="search" size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Pesquisar evento" aria-label="Pesquisar evento" /></label>
        <select aria-label="Filtrar por estado" value={status} onChange={e => setStatus(e.target.value)}><option value="all">Todos os estados</option><option value="draft">Rascunhos</option><option value="published">Publicados</option><option value="archived">Arquivados</option></select></div>}
      {filtered.length ? <div className="event-list">{(overview && !query && status === "all" ? filtered.slice(0, 5) : filtered).map(event => <Link className="event-row" key={event.public_id} href={`/photographer/eventos/${event.public_id}`}>
        <span className="event-symbol"><StudioIcon name="calendar" /></span><span className="event-title"><strong>{event.title}</strong><small>{eventDate(event.starts_at)}</small></span>
        <span className={`status-badge ${event.status}`}>{statusNames[event.status]}</span><StudioIcon name="arrow" size={18}/>
      </Link>)}</div> : <div className="studio-empty"><StudioIcon name="calendar" size={28}/><p>{events.length ? "Nenhum evento corresponde à pesquisa." : "Os seus eventos vão aparecer aqui."}</p>
        {!overview && !events.length && <Link className="text-link" href="/photographer/novo">Criar evento <StudioIcon name="arrow" size={16}/></Link>}</div>}
    </section>
  </div>;
}
