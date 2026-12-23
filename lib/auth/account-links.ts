import { hashToken, newSessionToken } from "./crypto";
import { hashPassword, isPasswordWithinLimit } from "./password";
import type { Pool } from "pg";

export type ChallengePurpose = "signup" | "reset";
export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const isValidEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const isNewPasswordValid = (value: string) => value.length >= 12 && isPasswordWithinLimit(value);

export function accountLink(purpose: ChallengePurpose, token: string, base: string) {
  const url = new URL(purpose === "signup" ? "/confirmar-conta" : "/repor-palavra-passe", base);
  url.hash = token;
  return url.toString();
}

export async function issueChallenge(pool: Pool, purpose: ChallengePurpose, email: string, name?: string) {
  await pool.query(`DELETE FROM account_challenges WHERE token_hash IN (
    SELECT token_hash FROM account_challenges WHERE expires_at <= now() LIMIT 100
  )`);
  const account = await pool.query("SELECT id FROM accounts WHERE email = $1", [email]);
  if ((purpose === "signup" && account.rowCount) || (purpose === "reset" && !account.rowCount)) return null;
  const token = newSessionToken();
  await pool.query(
    `INSERT INTO account_challenges (token_hash, email, display_name, purpose, expires_at)
     VALUES ($1, $2, $3, $4, now() + interval '1 hour')
     ON CONFLICT (email, purpose) DO UPDATE SET token_hash = EXCLUDED.token_hash,
       display_name = EXCLUDED.display_name, expires_at = EXCLUDED.expires_at, created_at = now()`,
    [hashToken(token), email, name ?? null, purpose],
  );
  return token;
}

// The password is chosen only by the person who possesses the email link.
export async function consumeChallenge(pool: Pool, purpose: ChallengePurpose, token: string, password: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !isNewPasswordValid(password)) return null;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT email, display_name FROM account_challenges WHERE token_hash = $1 AND purpose = $2 AND expires_at > now() FOR UPDATE",
      [hashToken(token), purpose],
    );
    if (!result.rowCount) { await client.query("ROLLBACK"); return null; }
    const challenge = result.rows[0] as { email: string; display_name: string | null };
    const hash = await hashPassword(password);
    let accountId: string | undefined;
    if (purpose === "signup") {
      const created = await client.query(
        "INSERT INTO accounts (email, display_name, password_hash, email_verified_at) VALUES ($1, $2, $3, now()) ON CONFLICT (email) DO NOTHING RETURNING id",
        [challenge.email, challenge.display_name, hash],
      );
      accountId = created.rows[0]?.id;
    } else {
      const updated = await client.query(
        "UPDATE accounts SET password_hash = $2 WHERE email = $1 RETURNING id", [challenge.email, hash],
      );
      accountId = updated.rows[0]?.id;
      if (accountId) await client.query("DELETE FROM sessions WHERE account_id = $1", [accountId]);
    }
    await client.query("DELETE FROM account_challenges WHERE email = $1", [challenge.email]);
    await client.query("COMMIT");
    return accountId ?? null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
