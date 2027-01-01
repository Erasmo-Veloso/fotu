"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";

type Mode = "signup" | "reset" | "complete-signup" | "complete-reset";
const content: Record<Mode, { title: string; description: string; button: string }> = {
  signup: { title: "Criar conta Fotu", description: "Crie a sua conta gratuita para gerir eventos no Fotu Studio.", button: "Enviar ligação de confirmação" },
  reset: { title: "Recuperar palavra-passe", description: "Introduza o e-mail da sua conta para receber uma ligação de recuperação.", button: "Enviar ligação" },
  "complete-signup": { title: "Activar conta", description: "Defina uma palavra-passe para concluir o registo.", button: "Criar conta e entrar" },
  "complete-reset": { title: "Nova palavra-passe", description: "Defina uma nova palavra-passe para a sua conta.", button: "Guardar palavra-passe" },
};

export default function AccountForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const token = useRef("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const completing = mode.startsWith("complete-");
  useEffect(() => {
    if (completing && window.location.hash) {
      token.current = window.location.hash.slice(1);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [completing]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    if (completing && !token.current) { setError("Abra a ligação recebida por e-mail ou faça um novo pedido."); return; }
    if (completing && data.get("password") !== data.get("confirm")) { setError("As palavras-passe não coincidem."); return; }
    setError(""); setBusy(true);
    try {
      const response = await fetch(`/api/auth/account/${mode}`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(completing ? { token: token.current, password: data.get("password") } : { email: data.get("email"), name: data.get("name") }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível concluir o pedido."); return; }
      if (mode === "complete-signup") { router.replace("/photographer"); router.refresh(); return; }
      setDone(true);
    } catch { setError("Não foi possível ligar ao serviço. Tente novamente."); }
    finally { setBusy(false); }
  }
  return <main className="login-page">
    <Link href="/" className="login-brand"><Image src="/brand/fotu-logo.svg" alt="Fotu" width={120} height={32}/></Link>
    <section className="login-card">
      <h1>{content[mode].title}</h1><p>{content[mode].description}</p>
      {done ? <div role="status" className="account-feedback">
        <p>{mode === "complete-reset" ? "Palavra-passe alterada. Já pode iniciar sessão." : "Se o endereço estiver elegível, receberá uma mensagem com a ligação. Verifique também o spam."}</p>
      </div> : <form className="login-form" onSubmit={submit}>
        {mode === "signup" && <label>Nome ou nome do estúdio <input name="name" minLength={2} maxLength={100} autoComplete="organization" required /></label>}
        {!completing && <label>E-mail <input name="email" type="email" maxLength={254} autoComplete="email" required /></label>}
        {completing && <>
          <label>Palavra-passe <input name="password" type="password" minLength={12} autoComplete="new-password" required /></label>
          <label>Confirmar palavra-passe <input name="confirm" type="password" minLength={12} autoComplete="new-password" required /></label>
          <small>Use pelo menos 12 caracteres e até 72 bytes.</small>
        </>}
        <button className="studio-primary" disabled={busy}>{busy ? "A processar…" : content[mode].button}</button>
        {error && <p role="alert" className="state-error">{error}</p>}
      </form>}
      {mode === "signup" && <p className="account-legal">Ao criar uma conta, aceita os <Link href="/termos">Termos de Uso</Link> e confirma que leu a <Link href="/privacidade">Política de Privacidade</Link>.</p>}
      <div className="account-links"><Link href="/login">Voltar ao início de sessão</Link>
        {(mode === "reset" || mode === "complete-reset") && <Link href="/recuperar-conta">Pedir nova ligação</Link>}
        {mode === "complete-signup" && <Link href="/registar">Pedir nova ligação</Link>}
      </div>
    </section>
  </main>;
}
