"use client";

import { useEffect, useState } from "react";
import { eventSharePath } from "@/lib/events/share-link";
import { StudioIcon } from "../../studio-shell";

export default function ShareLinkButton({ publicId, label = "Copiar link" }: { publicId: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const [manualLink, setManualLink] = useState("");
  useEffect(() => {
    if (state !== "copied") return;
    const timer = window.setTimeout(() => setState("idle"), 3000);
    return () => window.clearTimeout(timer);
  }, [state]);
  async function copy() {
    const link = new URL(eventSharePath(publicId), window.location.origin).href;
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch {
      setManualLink(link); setState("manual");
    }
  }
  return <div className="share-link-control">
    <button type="button" className="studio-primary" onClick={() => void copy()}>
      {state === "copied" ? <span aria-hidden="true">✓</span> : <StudioIcon name="link"/>}
      {state === "copied" ? "Link copiado" : label}
    </button>
    <span className="visually-hidden" role="status">{state === "copied" ? "Ligação de partilha copiada." : ""}</span>
    {state === "manual" && <label className="share-manual">Copie esta ligação
      <input readOnly value={manualLink} onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()}/>
    </label>}
  </div>;
}
