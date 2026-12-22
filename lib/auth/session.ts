import { cookies } from "next/headers";
import { pool } from "./store";
import { hashToken, newSessionToken } from "./crypto";

export const SESSION_COOKIE = "fotu_session";
const SESSION_DAYS = 14;

export async function createSession(accountId: string) {
  const token = newSessionToken();
  await pool.query("INSERT INTO sessions (account_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '14 days')", [accountId, hashToken(token)]);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400 });
}

export async function getCurrentAccount() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const result = await pool.query("SELECT a.id, a.email FROM accounts a JOIN sessions s ON s.account_id = a.id WHERE s.token_hash = $1 AND s.expires_at > now()", [hashToken(token)]);
  return result.rows[0] ?? null;
}

export async function deleteCurrentSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await pool.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
  jar.delete(SESSION_COOKIE);
}
