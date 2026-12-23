import { accountLink, consumeChallenge, isNewPasswordValid, isValidEmail, issueChallenge, normalizeEmail } from "./account-links";
import { requestAppOrigin, mailConfigured, sendAccountMail } from "./account-mail";
import { getLoginRateLimiter } from "./rate-limit";
import { createSession } from "./session";
import { pool } from "./store";

const unavailable = () => Response.json({ error: "Serviço temporariamente indisponível." }, { status: 503 });

export async function accountAction(request: Request, action: string) {
  if (!["signup", "reset", "complete-signup", "complete-reset"].includes(action))
    return Response.json({ error: "Pedido inválido." }, { status: 404 });
  try {
    const origin = requestAppOrigin(request);
    if (!origin)
      return Response.json({ error: "Pedido inválido." }, { status: 403 });
    const production = process.env.NODE_ENV === "production";
    const ip = process.env.FOTU_TRUSTED_CLIENT_IP_HEADER === "x-real-ip" ? request.headers.get("x-real-ip")?.trim() : undefined;
    if (production && !ip) return unavailable();
    if (Number(request.headers.get("content-length") || 0) > 4096)
      return Response.json({ error: "Pedido inválido." }, { status: 413 });
    const raw = await request.text();
    if (raw.length > 4096) return Response.json({ error: "Pedido inválido." }, { status: 413 });
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { return Response.json({ error: "Pedido inválido." }, { status: 400 }); }
    if (!body || typeof body !== "object") return Response.json({ error: "Pedido inválido." }, { status: 400 });
    const limiter = getLoginRateLimiter();
    if (!(await limiter.allow([`account:${action}:ip:${ip || "local"}`])))
      return Response.json({ error: "Demasiadas tentativas. Tente novamente mais tarde." }, { status: 429 });

    if (action === "signup" || action === "reset") {
      const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!isValidEmail(email) || (action === "signup" && (name.length < 2 || name.length > 100)))
        return Response.json({ error: "Verifique os dados introduzidos." }, { status: 400 });
      if (!mailConfigured()) return unavailable();
      if (!(await limiter.allow([`account:${action}:email:${email}`])))
        return Response.json({ ok: true });
      const token = await issueChallenge(pool, action, email, action === "signup" ? name : undefined);
      if (token) {
        try { await sendAccountMail(email, action, accountLink(action, token, origin)); }
        catch { console.error("Fotu: falha no envio de e-mail de conta."); }
      }
      return Response.json({ ok: true });
    }
    const token = typeof body.token === "string" ? body.token : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!isNewPasswordValid(password))
      return Response.json({ error: "Use pelo menos 12 caracteres e até 72 bytes." }, { status: 400 });
    const purpose = action === "complete-signup" ? "signup" : "reset";
    const id = await consumeChallenge(pool, purpose, token, password);
    if (!id) return Response.json({ error: "Ligação inválida ou expirada. Faça um novo pedido." }, { status: 400 });
    if (purpose === "signup") await createSession(id);
    return Response.json({ ok: true });
  } catch {
    return unavailable();
  }
}
