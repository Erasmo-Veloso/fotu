import bcrypt from "bcryptjs";
import type { LoginRateLimiter } from "./rate-limit";

// A valid bcrypt hash keeps the password verification work comparable for unknown emails.
export const DUMMY_PASSWORD_HASH = "$2b$12$aUSr/7Yeu7N9ceAgnGtDgOTeBeu7ft7uEFFNihnnfIUKTa49Ie8ca";
type Account = { id: string; email: string; password_hash: string };
type LoginDependencies = {
  findAccount(email: string): Promise<Account | null>;
  createSession(accountId: string): Promise<void>;
  comparePassword(password: string, hash: string): Promise<boolean>;
  rateLimiter: LoginRateLimiter;
};

export function createLoginHandler(deps: LoginDependencies) {
  return async function POST(request: Request): Promise<Response> {
    let body: unknown;
    try { body = await request.json(); } catch { return Response.json({ error: "Credenciais inválidas." }, { status: 400 }); }
    const { email, password } = (body ?? {}) as { email?: unknown; password?: unknown };
    if (typeof email !== "string" || typeof password !== "string" || password.length > 1024) return Response.json({ error: "Credenciais inválidas." }, { status: 400 });
    const normalizedEmail = email.trim().toLowerCase();
    const rateLimitKeys = [`email:${normalizedEmail}`];
    const trustedIpHeader = process.env.FOTU_TRUSTED_CLIENT_IP_HEADER?.toLowerCase();
    if (trustedIpHeader === "x-real-ip") {
      const trustedIp = request.headers.get(trustedIpHeader)?.trim();
      if (trustedIp) rateLimitKeys.push(`ip:${trustedIp}`);
    }
    let aggregateAllowed: boolean;
    let allowed: boolean;
    try {
      aggregateAllowed = await deps.rateLimiter.allowAggregate();
      if (!aggregateAllowed) return Response.json({ error: "E-mail ou palavra-passe incorrectos." }, { status: 429 });
      allowed = await deps.rateLimiter.allow(rateLimitKeys);
    }
    catch { return Response.json({ error: "Serviço temporariamente indisponível." }, { status: 503 }); }
    const account = await deps.findAccount(normalizedEmail);
    const matches = await deps.comparePassword(password, account?.password_hash ?? DUMMY_PASSWORD_HASH);
    if (!account || !matches) return Response.json({ error: "E-mail ou palavra-passe incorrectos." }, { status: allowed ? 401 : 429 });
    await deps.createSession(account.id);
    return Response.json({ ok: true });
  };
}

type SessionAccount = { id: string; email: string } | null;
export function createLogoutHandler(deleteSession: () => Promise<void>) {
  return async function POST(): Promise<Response> { await deleteSession(); return Response.json({ ok: true }); };
}
export function createSessionLookupHandler(getAccount: () => Promise<SessionAccount>) {
  return async function GET(): Promise<Response> {
    const account = await getAccount();
    return account ? Response.json({ account }) : Response.json({ error: "Não autenticado." }, { status: 401 });
  };
}
export async function resolvePhotographerAccess(getAccount: () => Promise<SessionAccount>) {
  const account = await getAccount();
  return account ? { authorized: true as const, account } : { authorized: false as const };
}
