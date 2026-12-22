import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth/session";
import { pool } from "@/lib/auth/store";

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Credenciais inválidas." }, { status: 400 }); }
  const { email, password } = (body ?? {}) as { email?: unknown; password?: unknown };
  if (typeof email !== "string" || typeof password !== "string" || password.length > 1024) return NextResponse.json({ error: "Credenciais inválidas." }, { status: 400 });
  const result = await pool.query("SELECT id, password_hash FROM accounts WHERE email = lower($1)", [email.trim()]);
  const account = result.rows[0];
  if (!account || !(await bcrypt.compare(password, account.password_hash))) return NextResponse.json({ error: "E-mail ou palavra-passe incorrectos." }, { status: 401 });
  await createSession(account.id);
  return NextResponse.json({ ok: true });
}
