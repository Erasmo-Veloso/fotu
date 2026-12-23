import type { ChallengePurpose } from "./account-links";

export function appOrigin() {
  const url = new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000");
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") throw new Error("HTTPS required");
  return url.origin;
}

export function requestAppOrigin(request: Request) {
  const configured = appOrigin();
  const supplied = request.headers.get("origin");
  if (supplied === configured) return configured;
  if (process.env.NODE_ENV !== "production" && supplied) {
    try {
      const a = new URL(configured);
      const b = new URL(supplied);
      const local = (host: string) => ["localhost", "127.0.0.1", "[::1]"].includes(host);
      if (supplied === b.origin && local(a.hostname) && local(b.hostname) && a.protocol === b.protocol && a.port === b.port) return b.origin;
    } catch { /* Reject malformed origins. */ }
  }
  return null;
}

export function mailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.FOTU_MAIL_FROM) ||
    (process.env.NODE_ENV !== "production" && process.env.FOTU_DEV_MAIL_LOG === "true");
}

export async function sendAccountMail(email: string, purpose: ChallengePurpose, link: string) {
  if (process.env.NODE_ENV !== "production" && process.env.FOTU_DEV_MAIL_LOG === "true") {
    console.info("[Fotu desenvolvimento] Ligação de conta:", link);
    return;
  }
  const key = process.env.RESEND_API_KEY;
  const from = process.env.FOTU_MAIL_FROM;
  if (!key || !from) throw new Error("Mail not configured");
  const title = purpose === "signup" ? "Confirme a sua conta Fotu" : "Reponha a sua palavra-passe Fotu";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [email], subject: title,
      text: `${title}\n\nAbra esta ligação para definir a palavra-passe. É válida durante uma hora.\n\n${link}\n\nSe não fez este pedido, ignore esta mensagem.` }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Mail delivery failed");
}
