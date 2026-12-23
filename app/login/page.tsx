"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
export default function LoginPage() {
  const router = useRouter(); const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); const data = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) });
    if (!response.ok) { setError("Não foi possível iniciar sessão. Verifique as credenciais."); return; }
    router.replace("/photographer"); router.refresh();
  }
  return <main className="login-page"><Link href="/" className="login-brand"><Image src="/brand/fotu-logo.svg" alt="Fotu" width={120} height={32}/></Link>
    <section className="login-card"><h1>Área do fotógrafo</h1><p>Inicie sessão para gerir os seus eventos e fotografias.</p>
      <form className="login-form" onSubmit={submit}><label>E-mail <input name="email" type="email" autoComplete="username" required /></label><label>Palavra-passe <input name="password" type="password" autoComplete="current-password" required /></label><button className="studio-primary">Entrar no Studio</button>{error && <p role="alert" className="state-error">{error}</p>}</form>
      <div className="account-links"><Link href="/recuperar-conta">Esqueci-me da palavra-passe</Link><Link href="/registar">Criar conta gratuita</Link></div>
    </section></main>;
}
