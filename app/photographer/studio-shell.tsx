"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

export function StudioIcon({ name, size = 20 }: { name: "grid" | "calendar" | "plus" | "logout" | "camera" | "arrow" | "upload" | "link" | "search" | "check"; size?: number }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    logout: <><path d="M10 4H5v16h5m5-12 4 4-4 4m-7-4h11"/></>,
    camera: <><path d="M4 7h4l2-3h4l2 3h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/></>,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>,
    upload: <><path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/></>,
    link: <><path d="m10 14 4-4m-6 6-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 1 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 0)"/></>,
    search: <><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export default function StudioShell({ email, children }: { email: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [error, setError] = useState("");
  async function logout() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      router.replace("/login"); router.refresh();
    } catch { setError("Não foi possível terminar a sessão. Tente novamente."); }
  }
  return <div className="studio">
    <aside className="studio-sidebar">
      <Link className="studio-brand" href="/"><Image src="/brand/fotu-logo.svg" alt="Fotu" width={115} height={32} priority /><span>Studio</span></Link>
      <nav className="studio-nav" aria-label="Área do fotógrafo">
        <Link className={pathname === "/photographer" ? "active" : ""} href="/photographer"><StudioIcon name="grid" /> Visão geral</Link>
        <Link className={pathname.startsWith("/photographer/eventos") ? "active" : ""} href="/photographer/eventos"><StudioIcon name="calendar" /> Eventos</Link>
      </nav>
      <div className="studio-account">
        <div className="account-avatar">{email.slice(0, 1).toUpperCase()}</div>
        <div className="account-text"><strong>Fotógrafo</strong><span>{email}</span></div>
        <button type="button" className="icon-button" onClick={logout} aria-label="Terminar sessão" title="Terminar sessão"><StudioIcon name="logout" /></button>
      </div>
      {error && <p role="alert" className="state-error">{error}</p>}
    </aside>
    <main className="studio-main">{children}</main>
  </div>;
}
