"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
export default function LoginPage() {
  const router = useRouter(); const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); const data = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) });
    if (!response.ok) { setError("Não foi possível iniciar sessão. Verifique as credenciais."); return; }
    router.replace("/photographer"); router.refresh();
  }
  return <main className="site-shell"><section className="section-heading"><h1>Iniciar sessão</h1><form onSubmit={submit}><label>E-mail <input name="email" type="email" autoComplete="username" required /></label><label>Palavra-passe <input name="password" type="password" autoComplete="current-password" required /></label><button className="button button-primary">Entrar</button>{error && <p role="alert">{error}</p>}</form></section></main>;
}
