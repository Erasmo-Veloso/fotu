import { getLoginRateLimiter } from "@/lib/auth/rate-limit";
import { verifyPassword } from "@/lib/auth/password";
import { createLoginHandler } from "@/lib/auth/handlers";
import { createSession } from "@/lib/auth/session";
import { pool } from "@/lib/auth/store";

export const POST = createLoginHandler({
  async findAccount(email) {
    const result = await pool.query("SELECT id, email, password_hash FROM accounts WHERE email = lower($1)", [email]);
    return result.rows[0] ?? null;
  },
  createSession,
  comparePassword: verifyPassword,
  rateLimiter: getLoginRateLimiter(),
});
